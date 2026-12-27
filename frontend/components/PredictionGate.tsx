'use client'

import {
  CheckCircle2,
  Loader2,
  LockKeyhole,
  LockKeyholeOpen,
  Play,
  TriangleAlert,
  XCircle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { VerifyResult } from '@/lib/types'
import { cn } from '@/lib/utils'

interface PredictionGateProps {
  prediction: string
  onPredictionChange: (value: string) => void
  onRun: () => void
  running: boolean
  stale: boolean
  sealedPrediction: string | null
  verification: VerifyResult | null
}

export function PredictionGate({
  prediction,
  onPredictionChange,
  onRun,
  running,
  stale,
  sealedPrediction,
  verification,
}: PredictionGateProps) {
  if (sealedPrediction !== null) {
    const matched = verification?.matched ?? false
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-primary/25 bg-primary/10 text-primary">
            <LockKeyhole className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-medium text-foreground">Prediction sealed</p>
            <p className="text-xs text-muted-foreground">
              Committed before the code was allowed to run.
            </p>
          </div>
        </div>

        {verification && (
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold',
              matched
                ? 'border-success/30 bg-success/10 text-success'
                : 'border-warning/30 bg-warning/10 text-warning',
            )}
          >
            {matched ? (
              <CheckCircle2 className="size-3.5" aria-hidden="true" />
            ) : (
              <XCircle className="size-3.5" aria-hidden="true" />
            )}
            {matched ? 'Matched' : 'Mismatch'}
          </span>
        )}
      </div>
    )
  }

  const unlocked = prediction.trim().length > 0
  const canRun = unlocked && !running && !stale

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault()
      if (canRun) onRun()
    }
  }

  const gateState = stale ? 'stale' : running ? 'running' : unlocked ? 'open' : 'locked'

  return (
    <div className="space-y-3.5 p-4">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="prediction-input"
            className="text-sm font-medium leading-relaxed text-foreground"
          >
            What do you think this code will output for the input above?
          </label>
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] font-medium',
              gateState === 'stale' && 'border-warning/30 bg-warning/10 text-warning',
              gateState === 'locked' && 'border-border bg-muted text-muted-foreground',
              (gateState === 'open' || gateState === 'running') &&
                'border-primary/35 bg-primary/10 text-primary',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'size-1.5 rounded-full',
                gateState === 'stale' && 'bg-warning',
                gateState === 'locked' && 'bg-muted-foreground/70',
                (gateState === 'open' || gateState === 'running') && 'bg-primary',
              )}
            />
            {gateState === 'stale'
              ? 'Stale'
              : gateState === 'running'
                ? 'Running'
                : gateState === 'open'
                  ? 'Gate open'
                  : 'Gate locked'}
          </span>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Type the exact stdout, line breaks included. The gate opens the moment you commit to a
          guess.
        </p>
      </div>

      <textarea
        id="prediction-input"
        value={prediction}
        onChange={(event) => onPredictionChange(event.target.value)}
        onKeyDown={handleKeyDown}
        rows={3}
        disabled={stale || running}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        placeholder="Type your predicted stdout..."
        className={cn(
          'w-full resize-y rounded-lg border border-input bg-background px-3 py-2.5 font-mono text-[13px] leading-6 text-foreground transition-colors placeholder:text-muted-foreground/45 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60',
          unlocked && !stale && 'border-primary/45',
        )}
      />

      <div className="space-y-2">
        <Button
          type="button"
          onClick={onRun}
          disabled={!canRun}
          aria-describedby="prediction-gate-hint"
          className={cn(
            'h-10 gap-2 rounded-lg px-4 text-sm font-semibold',
            canRun && 'shadow-[0_10px_30px_-12px] shadow-primary/70',
          )}
        >
          {running ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : unlocked && !stale ? (
            <Play aria-hidden="true" />
          ) : (
            <LockKeyhole aria-hidden="true" />
          )}
          {running ? 'Executing code...' : 'Run & Check Truth'}
        </Button>

        <p
          id="prediction-gate-hint"
          className={cn(
            'flex items-start gap-1.5 text-xs leading-relaxed',
            stale ? 'text-warning' : 'text-muted-foreground',
          )}
        >
          {stale ? (
            <>
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              Your code changed since this diagnosis. Re-diagnose to apply a fresh counterexample
              before running.
            </>
          ) : running ? (
            <>
              <Loader2 className="mt-0.5 size-3.5 shrink-0 animate-spin" aria-hidden="true" />
              Running your code, then comparing it against your prediction...
            </>
          ) : unlocked ? (
            <>
              <LockKeyholeOpen className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
              Unlocked. Run the code to see what the interpreter actually does.
            </>
          ) : (
            <>
              <LockKeyhole className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              Locked. Run stays disabled until you type a prediction — commit to what you expect
              first.
            </>
          )}
        </p>
      </div>
    </div>
  )
}
