import { AlertTriangle, TimerOff, WifiOff, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { WorkspaceError } from '@/lib/types'
import { cn } from '@/lib/utils'

interface ErrorBannerProps {
  error: WorkspaceError
  onDismiss: () => void
  onSwitchToMock: () => void
  mockMode: boolean
}

export function ErrorBanner({ error, onDismiss, onSwitchToMock, mockMode }: ErrorBannerProps) {
  const isExecutionTimeout = error.kind === 'execution-timeout'
  const Icon = error.kind === 'unreachable' ? WifiOff : isExecutionTimeout ? TimerOff : AlertTriangle

  return (
    <div
      role="alert"
      className={cn(
        'flex items-start gap-3 rounded-xl border px-3.5 py-3',
        isExecutionTimeout
          ? 'border-warning/35 bg-warning/10'
          : 'border-destructive/35 bg-destructive/10',
      )}
    >
      <Icon
        className={cn(
          'mt-0.5 size-4 shrink-0',
          isExecutionTimeout ? 'text-warning' : 'text-destructive',
        )}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            'text-sm font-semibold',
            isExecutionTimeout ? 'text-warning' : 'text-destructive',
          )}
        >
          {error.title}
        </p>
        <p className="mt-1 break-words text-xs leading-relaxed text-muted-foreground">
          {error.detail}
        </p>
        {error.kind === 'unreachable' && !mockMode && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onSwitchToMock}
            className="mt-2.5 h-7 rounded-md px-2.5 text-xs"
          >
            Switch to Mock Mode
          </Button>
        )}
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss error"
        className="-m-1 grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  )
}
