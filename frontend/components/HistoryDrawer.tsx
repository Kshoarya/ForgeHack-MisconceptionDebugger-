'use client'

import { useEffect, useRef } from 'react'
import { CheckCircle2, Clock, History, Trash2, X, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { HistoryEntry } from '@/lib/types'
import { cn } from '@/lib/utils'

interface HistoryDrawerProps {
  open: boolean
  entries: HistoryEntry[]
  onClose: () => void
  onClear: () => void
}

const TIMESTAMP_FORMAT = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})

export function HistoryDrawer({ open, entries, onClose, onClear }: HistoryDrawerProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return

    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const frame = requestAnimationFrame(() => closeRef.current?.focus())

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
        return
      }

      if (event.key !== 'Tab') return

      const panel = panelRef.current
      if (!panel) return

      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.offsetParent !== null)

      if (focusable.length === 0) return

      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const active = document.activeElement

      if (event.shiftKey && (active === first || active === panel)) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && active === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)

    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
      previouslyFocused?.focus()
    }
  }, [open, onClose])

  if (!open) return null

  const total = entries.length
  const matchedCount = entries.filter((entry) => entry.matched).length
  const percent = total === 0 ? 0 : Math.round((matchedCount / total) * 100)

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 animate-in bg-black/65 backdrop-blur-[2px] duration-150 fade-in-0"
      />

      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="history-title"
        className="relative flex h-full w-full max-w-md animate-in flex-col border-l border-border bg-card shadow-2xl shadow-black/60 duration-200 slide-in-from-right-4"
      >
        <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-lg border border-primary/25 bg-primary/10 text-primary">
              <History className="size-4" aria-hidden="true" />
            </span>
            <div>
              <h2 id="history-title" className="text-sm font-semibold text-foreground">
                Session history
              </h2>
              <p className="text-xs text-muted-foreground">
                Past prediction gates, newest first
              </p>
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close history"
            className="grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </header>

        <div className="border-b border-border px-5 py-4">
          <div className="rounded-lg border border-border bg-background/60 p-3.5">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm font-medium text-foreground">
                {total === 0 ? 'No sessions yet' : `${matchedCount} of ${total} predictions matched`}
              </p>
              <span className="font-mono text-xs tabular-nums text-muted-foreground">
                {percent}%
              </span>
            </div>
            <div
              role="progressbar"
              aria-label="Share of predictions that matched the actual output"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
              className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"
            >
              <div
                className="h-full rounded-full bg-success transition-[width] duration-300"
                style={{ width: `${percent}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Stored locally in this browser via localStorage.
            </p>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {total === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 py-10 text-center">
              <span className="grid size-11 place-items-center rounded-xl border border-border bg-background text-muted-foreground">
                <History className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-medium text-foreground">Nothing debugged yet</p>
                <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">
                  Finish a prediction gate and the session lands here with its verdict.
                </p>
              </div>
            </div>
          ) : (
            <ol className="space-y-2.5">
              {entries.map((entry) => (
                <li
                  key={entry.id}
                  className="rounded-lg border border-border bg-background/60 p-3.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium text-foreground">
                        {entry.snippetName}
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                        {entry.misconception}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] font-semibold',
                        entry.matched
                          ? 'border-success/30 bg-success/10 text-success'
                          : 'border-warning/30 bg-warning/10 text-warning',
                      )}
                    >
                      {entry.matched ? (
                        <CheckCircle2 className="size-3" aria-hidden="true" />
                      ) : (
                        <XCircle className="size-3" aria-hidden="true" />
                      )}
                      {entry.matched ? 'Matched' : 'Mismatch'}
                    </span>
                  </div>
                  <p className="mt-2.5 flex items-center gap-1.5 font-mono text-[10.5px] text-muted-foreground/80">
                    <Clock className="size-3" aria-hidden="true" />
                    <time dateTime={new Date(entry.timestamp).toISOString()}>
                      {TIMESTAMP_FORMAT.format(new Date(entry.timestamp))}
                    </time>
                  </p>
                </li>
              ))}
            </ol>
          )}
        </div>

        <footer className="flex items-center justify-between gap-3 border-t border-border px-5 py-3.5">
          <p className="text-[11px] text-muted-foreground">
            {total} session{total === 1 ? '' : 's'} saved
          </p>
          <Button
            type="button"
            variant="ghost"
            onClick={onClear}
            disabled={total === 0}
            className="h-8 gap-1.5 rounded-lg px-2.5 text-xs text-muted-foreground hover:text-destructive"
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
            Clear history
          </Button>
        </footer>
      </div>
    </div>
  )
}
