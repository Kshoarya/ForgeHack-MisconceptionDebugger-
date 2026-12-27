import type { ReactNode, Ref } from 'react'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

export type StepStatus = 'pending' | 'active' | 'done'

interface StepShellProps {
  step: string
  label: string
  status: StepStatus
  isLast?: boolean
  sectionRef?: Ref<HTMLElement>
  children: ReactNode
}

export function StepShell({
  step,
  label,
  status,
  isLast = false,
  sectionRef,
  children,
}: StepShellProps) {
  return (
    <li className="relative pl-11">
      {!isLast && (
        <span
          aria-hidden="true"
          className={cn(
            'absolute bottom-0 left-[13.5px] top-8 w-px',
            status === 'done' ? 'bg-success/35' : 'bg-border',
          )}
        />
      )}

      <span
        aria-hidden="true"
        className={cn(
          'absolute left-0 top-0.5 grid size-7 place-items-center rounded-full border font-mono text-[11px] font-semibold tabular-nums transition-colors',
          status === 'done' && 'border-success/40 bg-success/15 text-success',
          status === 'active' && 'border-primary/60 bg-primary/15 text-primary',
          status === 'pending' && 'border-border bg-card text-muted-foreground/70',
        )}
      >
        {status === 'done' ? <Check className="size-3.5" /> : step}
      </span>

      <section
        ref={sectionRef}
        aria-label={`Step ${Number(step)}: ${label}`}
        className={cn(
          'scroll-mt-4 overflow-hidden rounded-xl border bg-card transition-colors',
          status === 'active' ? 'border-primary/35' : 'border-border',
          status === 'pending' && 'bg-card/40',
        )}
      >
        <header className="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-2.5">
          <h2 className="text-[13px] font-medium text-foreground/90">{label}</h2>
          <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground/70">
            Step {step}
          </span>
        </header>
        {children}
      </section>
    </li>
  )
}
