import type { HistoryEntry } from '@/lib/types'

export const HISTORY_STORAGE_KEY = 'misconception-debugger:history:v1'
export const HISTORY_LIMIT = 50

function isHistoryEntry(value: unknown): value is HistoryEntry {
  if (typeof value !== 'object' || value === null) return false
  const entry = value as Record<string, unknown>
  return (
    typeof entry.id === 'string' &&
    typeof entry.timestamp === 'number' &&
    Number.isFinite(entry.timestamp) &&
    typeof entry.snippetName === 'string' &&
    typeof entry.misconception === 'string' &&
    typeof entry.matched === 'boolean' &&
    typeof entry.prediction === 'string' &&
    typeof entry.actualOutput === 'string'
  )
}

export function loadHistory(): HistoryEntry[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isHistoryEntry).slice(0, HISTORY_LIMIT)
  } catch {
    return []
  }
}

export function saveHistory(entries: HistoryEntry[]): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(entries.slice(0, HISTORY_LIMIT)))
  } catch {
    // Storage can be blocked or full (private mode); history simply stays in memory.
  }
}
