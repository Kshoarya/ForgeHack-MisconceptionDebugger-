'use client'

import { useEffect, useRef } from 'react'
import { Lightbulb, LockKeyhole, Workflow } from 'lucide-react'
import { CounterexampleCard } from '@/components/CounterexampleCard'
import { DiffReveal } from '@/components/DiffReveal'
import { PredictionGate } from '@/components/PredictionGate'
import { StepShell, type StepStatus } from '@/components/StepShell'
import type {
  Diagnosis,
  SampleSnippet,
  VerifyResult,
} from '@/lib/types'

interface GuidedLoopProps {
  snippets: SampleSnippet[]
  diagnosis: Diagnosis | null
  stale: boolean
  diagnosing: boolean
  running: boolean
  prediction: string
  onPredictionChange: (value: string) => void
  onRun: () => void
  sealedPrediction: string | null
  actualOutput: string
  stderr: string
  timedOut: boolean
  verification: VerifyResult | null
  onSelectSnippet: (id: string) => void
  onEditCode: () => void
  onTryNext: () => void
}

export function GuidedLoop({
  snippets,
  diagnosis,
  stale,
  diagnosing,
  running,
  prediction,
  onPredictionChange,
  onRun,
  sealedPrediction,
  actualOutput,
  stderr,
  timedOut,
  verification,
  onSelectSnippet,
  onEditCode,
  onTryNext,
}: GuidedLoopProps) {
  const revealRef = useRef<HTMLElement>(null)
  const wasRevealedRef = useRef(false)
  const revealed = sealedPrediction !== null && verification !== null

  useEffect(() => {
    if (revealed && !wasRevealedRef.current) {
      wasRevealedRef.current = true
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const frame = requestAnimationFrame(() => {
        revealRef.current?.scrollIntoView({
          behavior: reduceMotion ? 'auto' : 'smooth',
          block: 'start',
        })
      })
      return () => cancelAnimationFrame(frame)
    }
    if (!revealed) wasRevealedRef.current = false
  }, [revealed])

  const step1Status: StepStatus = diagnosis ? (revealed ? 'done' : 'active') : 'pending'
  const step2Status: StepStatus = revealed ? 'done' : diagnosis ? 'active' : 'pending'
  const step3Status: StepStatus = revealed ? 'active' : 'pending'

  const statusText = diagnosing
    ? 'Analyzing mental model…'
    : running
      ? 'Executing and comparing…'
      : revealed
        ? verification?.matched
          ? 'Loop complete · matched'
          : 'Loop complete · mismatch'
        : diagnosis
          ? stale
            ? 'Code edited · re-diagnose to continue'
            : 'Step 2 of 3 · prediction gate'
          : 'Step 1 of 3 · awaiting diagnosis'

  return (
    <section aria-label="Guided learning loop" className="pb-2">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pb-3 pt-5 lg:px-6">
        <p className="flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
          <Workflow className="size-3.5 text-primary" aria-hidden="true" />
          Guided learning loop
        </p>
        <p aria-live="polite" className="font-mono text-[11px] text-muted-foreground">
          {statusText}
        </p>
      </div>

      <ol
        aria-label="Diagnose, predict, then reveal the truth"
        className="space-y-5 px-4 lg:px-6"
      >
        <StepShell step="01" label="Diagnosis & counterexample" status={step1Status}>
          {diagnosis ? (
            <CounterexampleCard diagnosis={diagnosis} stale={stale} />
          ) : (
            <div className="space-y-3 p-4">
              <p className="text-sm leading-relaxed text-muted-foreground">
                Paste buggy Python on the left and press{' '}
                <span className="font-medium text-foreground">Diagnose Misconception</span>.
                You&apos;ll get the suspected wrong mental model plus the smallest input where the
                code stops matching it.
              </p>
              <div>
                <p className="text-[10.5px] font-medium uppercase tracking-[0.14em] text-muted-foreground/70">
                  Or load a sample bug
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {snippets.map((snippet) => (
                    <button
                      key={snippet.id}
                      type="button"
                      onClick={() => onSelectSnippet(snippet.id)}
                      className="rounded-md border border-border bg-background px-2 py-1 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                    >
                      {snippet.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </StepShell>

        <StepShell step="02" label="Prediction gate" status={step2Status}>
          {diagnosis ? (
            <PredictionGate
              prediction={prediction}
              onPredictionChange={onPredictionChange}
              onRun={onRun}
              running={running}
              stale={stale}
              sealedPrediction={sealedPrediction}
              verification={verification}
            />
          ) : (
            <div className="flex items-start gap-2.5 p-4 text-sm text-muted-foreground">
              <LockKeyhole
                className="mt-0.5 size-4 shrink-0 text-muted-foreground/70"
                aria-hidden="true"
              />
              <p className="leading-relaxed">
                Locked until step 01 produces a counterexample. Run stays disabled until you commit
                to a prediction.
              </p>
            </div>
          )}
        </StepShell>

        <StepShell step="03" label="Truth reveal" status={step3Status} isLast sectionRef={revealRef}>
          {diagnosis && sealedPrediction !== null && verification !== null ? (
            <DiffReveal
              prediction={sealedPrediction}
              actualOutput={actualOutput}
              stderr={stderr}
              timedOut={timedOut}
              verification={verification}
              explanation={diagnosis.explanation}
              onEditCode={onEditCode}
              onTryNext={onTryNext}
            />
          ) : (
            <div className="flex items-start gap-2.5 p-4 text-sm text-muted-foreground">
              <Lightbulb
                className="mt-0.5 size-4 shrink-0 text-muted-foreground/70"
                aria-hidden="true"
              />
              <p className="leading-relaxed">
                Prediction and reality side by side, plus the reason the interpreter did what it
                did.
              </p>
            </div>
          )}
        </StepShell>
      </ol>

      <div aria-hidden="true" className="h-6" />
    </section>
  )
}
