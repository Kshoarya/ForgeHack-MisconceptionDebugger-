import { Terminal, TriangleAlert } from 'lucide-react'
import { InlineCode } from '@/components/InlineCode'
import type { Diagnosis } from '@/lib/types'

interface CounterexampleCardProps {
  diagnosis: Diagnosis
  stale: boolean
}

export function CounterexampleCard({ diagnosis, stale }: CounterexampleCardProps) {
  return (
    <div className="space-y-4 p-4">
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-md border border-warning/25 bg-warning/10 px-2 py-0.5 text-[11px] font-medium text-warning">
          <TriangleAlert className="size-3" aria-hidden="true" />
          Suspected misconception
        </span>
        <h3 className="mt-2.5 text-balance text-base font-semibold leading-snug text-foreground">
          {diagnosis.misconception}
        </h3>
        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
          <InlineCode text={diagnosis.hypothesis} />
        </p>
      </div>

      <figure className="overflow-hidden rounded-lg border border-border bg-background">
        <figcaption className="flex items-center justify-between gap-2 border-b border-border/80 bg-card/60 px-3 py-1.5 font-mono text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <Terminal className="size-3.5 text-primary" aria-hidden="true" />
            counterexample_input
          </span>
          <span className="hidden text-muted-foreground/70 sm:inline">stdin · minimal</span>
        </figcaption>
        <pre className="overflow-x-auto px-3 py-2.5 font-mono text-[13px] leading-6 text-foreground">
          <code>{diagnosis.counterexample_input}</code>
        </pre>
      </figure>

      {stale && (
        <p
          role="status"
          className="flex items-start gap-2 rounded-lg border border-warning/25 bg-warning/10 px-3 py-2 text-xs leading-relaxed text-warning"
        >
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          You edited the code after this diagnosis. Re-diagnose to refresh the mental model and
          unlock the prediction gate.
        </p>
      )}
    </div>
  )
}
