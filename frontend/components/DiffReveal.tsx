import { ArrowRight, CheckCircle2, Lightbulb, PencilLine, Terminal, UserRound, XCircle } from 'lucide-react'
import { InlineCode } from '@/components/InlineCode'
import { Button } from '@/components/ui/button'
import type { VerifyResult } from '@/lib/types'
import { cn } from '@/lib/utils'

interface DiffRevealProps {
  prediction: string
  actualOutput: string
  stderr: string
  timedOut: boolean
  verification: VerifyResult
  explanation: string
  onEditCode: () => void
  onTryNext: () => void
}

type OutputTone = 'success' | 'warning' | 'danger'

const OUTPUT_TONES: Record<OutputTone, { frame: string; header: string; divider: string }> = {
  success: {
    frame: 'border-success/35 bg-success/10',
    header: 'text-success',
    divider: 'border-success/20',
  },
  warning: {
    frame: 'border-warning/35 bg-warning/10',
    header: 'text-warning',
    divider: 'border-warning/20',
  },
  danger: {
    frame: 'border-destructive/40 bg-destructive/10',
    header: 'text-destructive',
    divider: 'border-destructive/25',
  },
}

interface OutputCardProps {
  label: string
  value: string
  tone: OutputTone
  icon: React.ReactNode
  footer?: React.ReactNode
}

function OutputCard({ label, value, tone, icon, footer }: OutputCardProps) {
  const styles = OUTPUT_TONES[tone]
  return (
    <div className={cn('flex min-h-28 flex-col overflow-hidden rounded-lg border', styles.frame)}>
      <div
        className={cn(
          'flex items-center gap-1.5 border-b px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em]',
          styles.header,
          styles.divider,
        )}
      >
        {icon}
        {label}
      </div>
      <pre className="flex-1 overflow-x-auto whitespace-pre-wrap break-words px-3 py-2.5 font-mono text-[13px] leading-6 text-foreground">
        {value}
      </pre>
      {footer}
    </div>
  )
}

export function DiffReveal({
  prediction,
  actualOutput,
  stderr,
  timedOut,
  verification,
  explanation,
  onEditCode,
  onTryNext,
}: DiffRevealProps) {
  const matched = verification.matched
  const actualDisplay = timedOut
    ? 'Execution timed out — no output was produced.'
    : actualOutput.length > 0
      ? actualOutput
      : '(no stdout)'

  return (
    <div className="space-y-4 p-4">
      <div
        className={cn(
          'flex items-start gap-2.5 rounded-lg border px-3.5 py-3',
          matched ? 'border-success/30 bg-success/10' : 'border-warning/30 bg-warning/10',
        )}
      >
        {matched ? (
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
        ) : (
          <XCircle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
        )}
        <div className="min-w-0">
          <p className={cn('text-sm font-semibold', matched ? 'text-success' : 'text-warning')}>
            {matched ? 'Matched — your mental model held' : 'Mismatch — you found the gap'}
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
            <InlineCode text={verification.feedback} />
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <OutputCard
          label="Your prediction"
          icon={<UserRound className="size-3.5" aria-hidden="true" />}
          value={prediction}
          tone={matched ? 'success' : 'warning'}
        />
        <OutputCard
          label="Actual output"
          icon={<Terminal className="size-3.5" aria-hidden="true" />}
          value={actualDisplay}
          tone={matched ? 'success' : 'danger'}
          footer={
            stderr.length > 0 ? (
              <div className="break-words border-t border-destructive/20 px-3 py-1.5 font-mono text-[11px] leading-relaxed text-destructive">
                <span className="sr-only">Standard error: </span>
                stderr: {stderr}
              </div>
            ) : undefined
          }
        />
      </div>

      <div className="rounded-lg border border-border bg-background/70 p-3.5">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-primary">
          <Lightbulb className="size-3.5" aria-hidden="true" />
          Why this happened
        </p>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          <InlineCode text={explanation} />
        </p>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Button
          type="button"
          variant="outline"
          onClick={onEditCode}
          className="h-10 gap-2 rounded-lg px-4 text-sm font-medium"
        >
          <PencilLine aria-hidden="true" />
          Edit Code &amp; Retry
        </Button>
        <Button
          type="button"
          onClick={onTryNext}
          className="h-10 gap-2 rounded-lg px-4 text-sm font-semibold"
        >
          <ArrowRight aria-hidden="true" />
          Try Next Bug
        </Button>
      </div>
    </div>
  )
}
