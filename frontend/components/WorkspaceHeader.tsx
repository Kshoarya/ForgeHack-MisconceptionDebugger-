'use client'

import { useEffect, useRef, useState } from 'react'
import { Braces, Check, ChevronDown, FileCode2, History, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { API_BASE_URL } from '@/lib/api'
import type { SampleSnippet } from '@/lib/types'
import { cn } from '@/lib/utils'

interface WorkspaceHeaderProps {
  snippets: SampleSnippet[]
  activeSnippetId: string | null
  onSelectSnippet: (id: string) => void
  mockMode: boolean
  onToggleMockMode: (next: boolean) => void
  historyCount: number
  onOpenHistory: () => void
  busy: boolean
}

interface SampleMenuProps {
  snippets: SampleSnippet[]
  activeSnippetId: string | null
  onSelectSnippet: (id: string) => void
  disabled: boolean
}

function SampleMenu({ snippets, activeSnippetId, onSelectSnippet, disabled }: SampleMenuProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([])

  useEffect(() => {
    if (!open) return

    function handlePointerDown(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
        triggerRef.current?.focus()
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)

    const activeIndex = Math.max(
      0,
      snippets.findIndex((snippet) => snippet.id === activeSnippetId),
    )
    const frame = requestAnimationFrame(() => itemRefs.current[activeIndex]?.focus())

    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open, snippets, activeSnippetId])

  function focusItem(index: number) {
    const count = snippets.length
    if (count === 0) return
    itemRefs.current[((index % count) + count) % count]?.focus()
  }

  function handleMenuKeyDown(event: React.KeyboardEvent<HTMLUListElement>) {
    const current = itemRefs.current.findIndex((item) => item === document.activeElement)
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      focusItem(current + 1)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      focusItem(current - 1)
    } else if (event.key === 'Home') {
      event.preventDefault()
      focusItem(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      focusItem(snippets.length - 1)
    }
  }

  function handleSelect(id: string) {
    onSelectSnippet(id)
    setOpen(false)
    triggerRef.current?.focus()
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault()
            setOpen(true)
          }
        }}
        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-2 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50"
      >
        <FileCode2 className="size-3.5 text-primary" aria-hidden="true" />
        <span>Samples</span>
        <ChevronDown
          className={cn('size-3.5 text-muted-foreground transition-transform', open && 'rotate-180')}
          aria-hidden="true"
        />
      </button>

      {open && (
        <ul
          role="menu"
          aria-label="Sample buggy Python snippets"
          onKeyDown={handleMenuKeyDown}
          className="absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] origin-top-right animate-in rounded-xl border border-border bg-popover p-1.5 shadow-2xl shadow-black/50 duration-150 fade-in-0 zoom-in-95"
        >
          {snippets.map((snippet, index) => {
            const active = snippet.id === activeSnippetId
            return (
              <li key={snippet.id} role="none">
                <button
                  ref={(node) => {
                    itemRefs.current[index] = node
                  }}
                  type="button"
                  role="menuitem"
                  onClick={() => handleSelect(snippet.id)}
                  className={cn(
                    'flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left outline-none transition-colors hover:bg-muted focus-visible:bg-muted',
                    active && 'bg-muted/60',
                  )}
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-foreground">
                      {snippet.name}
                      {active && (
                        <span className="rounded bg-primary/15 px-1.5 py-px text-[10px] font-semibold text-primary">
                          Loaded
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                      {snippet.description}
                    </span>
                  </span>
                  <Check
                    className={cn(
                      'mt-0.5 size-4 shrink-0 text-primary',
                      active ? 'opacity-100' : 'opacity-0',
                    )}
                    aria-hidden="true"
                  />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

export function WorkspaceHeader({
  snippets,
  activeSnippetId,
  onSelectSnippet,
  mockMode,
  onToggleMockMode,
  historyCount,
  onOpenHistory,
  busy,
}: WorkspaceHeaderProps) {
  const connectionLabel = mockMode
    ? 'simulated · ~600ms'
    : API_BASE_URL.replace(/^https?:\/\//, '')

  return (
    <header className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-3 border-b border-border bg-card px-4 py-3 lg:h-14 lg:flex-nowrap lg:px-6 lg:py-0">
      <div className="flex min-w-0 items-center gap-3">
        <span
          aria-hidden="true"
          className="grid size-9 shrink-0 place-items-center rounded-lg border border-primary/30 bg-primary/10 text-primary"
        >
          <Braces className="size-[18px]" />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[15px] font-semibold tracking-tight text-foreground">
              Misconception Debugger
            </h1>
            <span
              title="The full learning loop runs offline in Mock Mode. Sessions stay in this browser."
              className="inline-flex items-center gap-1 rounded-full border border-success/25 bg-success/10 px-2 py-0.5 text-[10.5px] font-medium text-success"
            >
              <ShieldCheck className="size-3" aria-hidden="true" />
              Offline-Ready
            </span>
          </div>
          <p className="mt-0.5 hidden text-xs text-muted-foreground sm:block">
            Diagnose the mental model, not just the bug.
          </p>
        </div>
      </div>

      <div className="ml-auto flex flex-wrap items-center gap-1.5">
        <span
          title={
            mockMode
              ? 'Mock Mode: responses are simulated in the browser with realistic latency.'
              : `Live backend: POST /diagnose, /run and /verify at ${API_BASE_URL}`
          }
          className="hidden items-center gap-1.5 rounded-md border border-border/80 bg-background/60 px-2 py-1 font-mono text-[10.5px] text-muted-foreground xl:inline-flex"
        >
          <span
            aria-hidden="true"
            className={cn('size-1.5 rounded-full', mockMode ? 'bg-primary' : 'bg-success')}
          />
          {connectionLabel}
        </span>

        <SampleMenu
          snippets={snippets}
          activeSnippetId={activeSnippetId}
          onSelectSnippet={onSelectSnippet}
          disabled={busy}
        />

        <button
          type="button"
          role="switch"
          aria-checked={mockMode}
          aria-label="Mock Mode"
          disabled={busy}
          onClick={() => onToggleMockMode(!mockMode)}
          title={
            mockMode
              ? 'Mock Mode is on: responses are simulated locally.'
              : 'Mock Mode is off: requests go to the live backend.'
          }
          className="inline-flex h-8 items-center gap-1.5 rounded-lg px-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50"
        >
          <span
            aria-hidden="true"
            className={cn(
              'relative h-5 w-9 rounded-full border transition-colors',
              mockMode ? 'border-primary/70 bg-primary' : 'border-border bg-input',
            )}
          >
            <span
              className={cn(
                'absolute top-1/2 size-3.5 -translate-y-1/2 rounded-full transition-all',
                mockMode
                  ? 'left-[18px] bg-primary-foreground'
                  : 'left-[2px] bg-muted-foreground',
              )}
            />
          </span>
          Mock Mode
        </button>

        <Button
          type="button"
          variant="outline"
          onClick={onOpenHistory}
          className="h-8 gap-1.5 rounded-lg px-2 text-xs font-medium"
        >
          <History className="size-3.5" aria-hidden="true" />
          History
          <span
            className="ml-0.5 inline-flex min-w-5 items-center justify-center rounded-md bg-secondary px-1.5 py-px font-mono text-[10px] text-secondary-foreground"
            aria-label={`${historyCount} saved sessions`}
          >
            {historyCount}
          </span>
        </Button>
      </div>
    </header>
  )
}
