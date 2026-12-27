'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { BrainCircuit, FileCode2, Loader2, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface CodeEditorPaneProps {
  code: string
  onCodeChange: (code: string) => void
  sampleName: string
  edited: boolean
  busy: boolean
  diagnosing: boolean
  hasDiagnosis: boolean
  stale: boolean
  onDiagnose: () => void
  onReset: () => void
  focusSignal: number
}

export function CodeEditorPane({
  code,
  onCodeChange,
  sampleName,
  edited,
  busy,
  diagnosing,
  hasDiagnosis,
  stale,
  onDiagnose,
  onReset,
  focusSignal,
}: CodeEditorPaneProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const escapeArmedRef = useRef(false)
  const [scrollTop, setScrollTop] = useState(0)

  const lineCount = useMemo(() => Math.max(1, code.split('\n').length), [code])

  useEffect(() => {
    if (focusSignal === 0) return
    const textarea = textareaRef.current
    if (!textarea) return
    textarea.focus()
    const end = textarea.value.length
    textarea.setSelectionRange(end, end)
  }, [focusSignal])

  function insertIndent() {
    const textarea = textareaRef.current
    if (!textarea) return
    const { selectionStart, selectionEnd, value } = textarea
    const caret = selectionStart + 4
    onCodeChange(`${value.slice(0, selectionStart)}    ${value.slice(selectionEnd)}`)
    requestAnimationFrame(() => {
      textarea.setSelectionRange(caret, caret)
    })
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Escape') {
      escapeArmedRef.current = true
      return
    }

    if (event.key === 'Tab') {
      const armed = escapeArmedRef.current
      escapeArmedRef.current = false
      if (armed || event.shiftKey) return
      event.preventDefault()
      if (!busy) insertIndent()
      return
    }

    escapeArmedRef.current = false

    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault()
      if (!busy) onDiagnose()
    }
  }

  const diagnoseLabel = diagnosing
    ? 'Analyzing mental model...'
    : stale
      ? 'Re-diagnose edited code'
      : hasDiagnosis
        ? 'Re-diagnose Misconception'
        : 'Diagnose Misconception'

  return (
    <section
      aria-label="Python code editor"
      className="flex min-h-0 flex-col border-b border-border bg-background lg:border-b-0 lg:border-r"
    >
      <div className="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-border bg-card/50 px-4">
        <div className="flex min-w-0 items-center gap-2 font-mono text-xs">
          <FileCode2 className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
          <span className="text-foreground/90">solution.py</span>
          {edited && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/25 bg-warning/10 px-1.5 py-px text-[10px] font-medium text-warning">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-warning" />
              edited
            </span>
          )}
        </div>
        <span
          className="hidden max-w-[50%] truncate rounded-md border border-border/80 px-2 py-0.5 text-[11px] text-muted-foreground sm:inline"
          title="Loaded sample snippet"
        >
          {sampleName}
        </span>
      </div>

      <div className="relative flex min-h-0 flex-1 overflow-hidden focus-within:ring-1 focus-within:ring-primary/30 focus-within:ring-inset">
        <div
          aria-hidden="true"
          className="w-12 shrink-0 overflow-hidden border-r border-border/70 bg-card/25"
        >
          <div
            className="py-4 text-right font-mono text-[13px] leading-6 text-muted-foreground/45"
            style={{ transform: `translateY(-${scrollTop}px)` }}
          >
            {Array.from({ length: lineCount }, (_, index) => (
              <div key={index} className="pr-3 tabular-nums">
                {index + 1}
              </div>
            ))}
          </div>
        </div>

        <textarea
          ref={textareaRef}
          value={code}
          onChange={(event) => onCodeChange(event.target.value)}
          onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
          onKeyDown={handleKeyDown}
          readOnly={busy}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          wrap="off"
          aria-label="Python code editor"
          aria-describedby="code-editor-hint"
          placeholder="Paste your buggy Python here..."
          className="min-h-[280px] w-full flex-1 resize-none overflow-auto bg-transparent px-4 py-4 font-mono text-[13px] leading-6 text-foreground caret-primary outline-none placeholder:text-muted-foreground/50"
        />
      </div>

      <p id="code-editor-hint" className="sr-only">
        Press Control or Command plus Enter to diagnose. Press Escape and then Tab to move focus out
        of the editor. Tab inserts four spaces.
      </p>

      <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-border bg-card/50 px-4 py-3">
        <Button
          type="button"
          onClick={onDiagnose}
          disabled={busy || code.trim().length === 0}
          aria-busy={diagnosing}
          className="h-10 gap-2 rounded-lg px-4 text-sm font-semibold"
        >
          {diagnosing ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : (
            <BrainCircuit aria-hidden="true" />
          )}
          {diagnoseLabel}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={onReset}
          disabled={busy}
          title="Restore the loaded sample's original code"
          className="h-10 gap-1.5 rounded-lg px-3.5 text-sm"
        >
          <RotateCcw aria-hidden="true" />
          Reset
        </Button>

        <p
          aria-hidden="true"
          className="ml-auto hidden items-center gap-1.5 text-[11px] text-muted-foreground xl:flex"
        >
          <kbd className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px]">
            Ctrl / ⌘
          </kbd>
          <span>+</span>
          <kbd className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px]">
            ↵
          </kbd>
          <span className="ml-1">to diagnose</span>
        </p>
      </div>
    </section>
  )
}
