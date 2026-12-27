import { outputsMatch } from '@/lib/compare'
import type { Diagnosis, RunResult, VerifyRequest, VerifyResult } from '@/lib/types'

const DIAGNOSE_LATENCY_MS = 600
const RUN_LATENCY_MS = 600
const VERIFY_LATENCY_MS = 480

type Family = 'off-by-one' | 'mutable-default' | 'floor-division' | 'falsy-zero'

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

const FAMILY_HINTS: Array<{ family: Family; hint: RegExp }> = [
  { family: 'off-by-one', hint: /\bcount_even\b|range\(\s*[01]\s*,\s*len\(/ },
  { family: 'mutable-default', hint: /\badd_item\b|def\s+\w+\([^)]*=\s*(\[\s*\]|\{\s*\})/ },
  { family: 'floor-division', hint: /\baverage\b|\btotal\s*\/\/\s*len\(/ },
  { family: 'falsy-zero', hint: /\btake\(|if\s+not\s+n\b/ },
]

function detectFamily(code: string): Family | null {
  const match = FAMILY_HINTS.find(({ hint }) => hint.test(code))
  return match ? match.family : null
}

function isBuggy(family: Family, code: string): boolean {
  switch (family) {
    case 'off-by-one':
      return /range\(\s*1\s*,/.test(code)
    case 'mutable-default':
      return /def\s+\w+\([^)]*=\s*\[\s*\]/.test(code)
    case 'floor-division':
      return /\/\//.test(code)
    case 'falsy-zero':
      return /if\s+not\s+n\b/.test(code) && !/\bn\s+is\s+None\b/.test(code)
  }
}

const COUNTEREXAMPLE_INPUTS: Record<Family, string> = {
  'off-by-one': '6',
  'mutable-default': 'apple\nbanana',
  'floor-division': '7 8',
  'falsy-zero': '0',
}

const DIAGNOSIS_COPY: Record<Family, { buggy: Diagnosis; fixed: Diagnosis }> = {
  'off-by-one': {
    buggy: {
      misconception: 'Off-by-one loop — index 0 is skipped',
      hypothesis:
        'You likely believe `range(1, len(numbers))` visits every position, but it starts at index 1, so the first element is never inspected.',
      counterexample_input: COUNTEREXAMPLE_INPUTS['off-by-one'],
      explanation:
        '`range(1, len(numbers))` begins at index 1, so `numbers[0]` is never tested. For the single even number `6`, the loop body runs zero times and `count_even` returns `0` instead of `1`.',
    },
    fixed: {
      misconception: 'No misconception detected — every index is visited',
      hypothesis:
        'This version starts the loop at index 0, so each element, including the first, is inspected. Your mental model and the interpreter should agree.',
      counterexample_input: COUNTEREXAMPLE_INPUTS['off-by-one'],
      explanation:
        '`range(len(numbers))` starts at index 0, so `numbers[0]` is included. With the counterexample `6`, `count_even` now returns `1`.',
    },
  },
  'mutable-default': {
    buggy: {
      misconception: 'Mutable default argument — one list is shared by every call',
      hypothesis:
        'You likely assume the default `[]` is built fresh on each call, but Python evaluates default arguments once, when the function is defined.',
      counterexample_input: COUNTEREXAMPLE_INPUTS['mutable-default'],
      explanation:
        'Default arguments are evaluated a single time at definition. The first call appends `apple`; the second call appends `banana` to that same list, which is why `apple` reappears in the second output.',
    },
    fixed: {
      misconception: 'No misconception detected — each call gets a fresh list',
      hypothesis:
        'This version creates its list inside the function body (with `items=None`), so calls no longer share state through the default argument.',
      counterexample_input: COUNTEREXAMPLE_INPUTS['mutable-default'],
      explanation:
        'When the default is `None` and a new list is created per call, each call starts empty. The two calls now print `[\'apple\']` and `[\'banana\']` independently.',
    },
  },
  'floor-division': {
    buggy: {
      misconception: 'Floor division — `//` discards the remainder',
      hypothesis:
        'You likely expect `//` to give the exact average (or to round normally), but floor division always drops the fractional part.',
      counterexample_input: COUNTEREXAMPLE_INPUTS['floor-division'],
      explanation:
        '`//` divides and floors: `15 // 2` is `7`, while `15 / 2` is the float `7.5`. The f-string prints `Average: 7` instead of `Average: 7.5`.',
    },
    fixed: {
      misconception: 'No misconception detected — true division returns a float',
      hypothesis:
        'This version uses `/`, which returns a float even when both operands are integers, so the fractional part survives.',
      counterexample_input: COUNTEREXAMPLE_INPUTS['floor-division'],
      explanation:
        '`/` performs true division, so `15 / 2` is `7.5` and the f-string prints `Average: 7.5`.',
    },
  },
  'falsy-zero': {
    buggy: {
      misconception: 'Falsy zero — `0` is treated as “no value”',
      hypothesis:
        'You likely read `if not n` as “if n was not provided”, but `0` is falsy in Python, so an explicit limit of 0 gets overwritten by the default.',
      counterexample_input: COUNTEREXAMPLE_INPUTS['falsy-zero'],
      explanation:
        '`not n` is `True` for both `None` and `0`, so the guard swaps your limit of `0` for `5`. `items[:5]` then returns the first five elements instead of the empty list `[]`.',
    },
    fixed: {
      misconception: 'No misconception detected — only `None` uses the default',
      hypothesis:
        'This version checks `is None`, so an explicit limit of `0` is respected and the slice returns an empty list.',
      counterexample_input: COUNTEREXAMPLE_INPUTS['falsy-zero'],
      explanation:
        '`n is None` is only true when no limit was passed. A limit of `0` survives the guard, and `items[:0]` correctly returns `[]`.',
    },
  },
}

const UNKNOWN_DIAGNOSIS: Diagnosis = {
  misconception: 'Unclassified pattern — not a bundled misconception',
  hypothesis:
    "Mock mode couldn't match this code to one of the bundled misconception templates, so treat this as a placeholder rather than a real diagnosis.",
  counterexample_input: '1',
  explanation:
    'Mock mode does not interpret arbitrary Python. Load a bundled sample to explore the full loop, or turn Mock Mode off to send your code to the live backend.',
}

const MISMATCH_REASONS: Record<Family, string> = {
  'off-by-one': 'The loop starts at index 1, so the first element never gets counted.',
  'mutable-default':
    'The default list is shared between calls, so state leaks from the first call into the second.',
  'floor-division': '`//` throws away the remainder instead of keeping the decimal part.',
  'falsy-zero': '`0` is falsy, so the guard replaced your explicit limit with the default.',
}

function hasNonTerminatingLoop(code: string): boolean {
  return /while\s+True\s*:/.test(code) && !/\bbreak\b/.test(code)
}

export async function mockDiagnose(code: string): Promise<Diagnosis> {
  await delay(DIAGNOSE_LATENCY_MS)

  if (hasNonTerminatingLoop(code)) {
    const family = detectFamily(code)
    return {
      misconception: 'Infinite loop — the loop condition never becomes false',
      hypothesis:
        'You likely expect the loop to finish once every number has been checked, but `while True` has no exit path, so execution never reaches the `return`.',
      counterexample_input: family ? COUNTEREXAMPLE_INPUTS[family] : '1',
      explanation:
        'A `while True` loop repeats forever unless a `break`, `return`, or raised exception ends it. This program is stopped by the 5-second time limit before it can print anything.',
    }
  }

  const family = detectFamily(code)
  if (!family) return { ...UNKNOWN_DIAGNOSIS }
  const copy = DIAGNOSIS_COPY[family]
  return { ...(isBuggy(family, code) ? copy.buggy : copy.fixed) }
}

function ok(stdout: string): RunResult {
  return { stdout, stderr: '', timed_out: false }
}

function integerError(token: string): RunResult {
  return {
    stdout: '',
    stderr: `ValueError: invalid literal for int() with base 10: '${token}'`,
    timed_out: false,
  }
}

function parseIntegerTokens(input: string): { numbers: number[]; badToken: string | null } {
  const tokens = input.trim().split(/\s+/).filter(Boolean)
  const badToken = tokens.find((token) => !/^-?\d+$/.test(token))
  if (badToken !== undefined) return { numbers: [], badToken }
  return { numbers: tokens.map(Number), badToken: null }
}

function runOffByOne(code: string, input: string): RunResult {
  const { numbers, badToken } = parseIntegerTokens(input)
  if (badToken !== null) return integerError(badToken)
  let total = 0
  for (let i = isBuggy('off-by-one', code) ? 1 : 0; i < numbers.length; i += 1) {
    if (numbers[i] % 2 === 0) total += 1
  }
  return ok(String(total))
}

function runMutableDefault(code: string, input: string): RunResult {
  const lines = input.replace(/\r\n?/g, '\n').replace(/\n$/, '')
  const values = lines.length === 0 ? [] : lines.split('\n')
  if (values.length < 2) {
    return { stdout: '', stderr: 'EOFError: EOF when reading a line', timed_out: false }
  }
  const [first, second] = values
  const secondList = isBuggy('mutable-default', code)
    ? `['${first}', '${second}']`
    : `['${second}']`
  return ok(`['${first}']\n${secondList}`)
}

function runFloorDivision(code: string, input: string): RunResult {
  const { numbers, badToken } = parseIntegerTokens(input)
  if (badToken !== null) return integerError(badToken)
  if (numbers.length === 0) {
    return { stdout: '', stderr: 'ZeroDivisionError: division by zero', timed_out: false }
  }
  const total = numbers.reduce((sum, value) => sum + value, 0)
  const label = code.includes('Average:') ? 'Average: ' : ''
  if (isBuggy('floor-division', code)) {
    return ok(`${label}${Math.floor(total / numbers.length)}`)
  }
  const quotient = total / numbers.length
  return ok(`${label}${Number.isInteger(quotient) ? quotient.toFixed(1) : String(quotient)}`)
}

function runFalsyZero(code: string, input: string): RunResult {
  const requested = input.trim()
  if (!/^-?\d+$/.test(requested)) {
    return integerError(requested.split(/\s+/)[0] ?? '')
  }

  const itemsMatch = code.match(/\btake\(\s*\[([^\]]*)\]/)
  const parsedItems = itemsMatch
    ? itemsMatch[1]
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean)
        .map(Number)
    : []
  const items =
    parsedItems.length > 0 && parsedItems.every(Number.isFinite)
      ? parsedItems
      : [1, 2, 3, 4, 5, 6]

  const defaultMatch = code.match(/^\s*n\s*=\s*(\d+)/m)
  const fallbackLimit = defaultMatch ? Number(defaultMatch[1]) : 5
  const limit = isBuggy('falsy-zero', code) && Number(requested) === 0 ? fallbackLimit : Number(requested)
  const sliced = limit <= 0 ? [] : items.slice(0, limit)
  return ok(`[${sliced.join(', ')}]`)
}

export async function mockRun(code: string, input: string): Promise<RunResult> {
  await delay(RUN_LATENCY_MS)

  if (hasNonTerminatingLoop(code)) {
    return {
      stdout: '',
      stderr: 'Execution timed out after 5 seconds (possible infinite loop).',
      timed_out: true,
    }
  }

  const family = detectFamily(code)
  if (!family) {
    return {
      stdout: '',
      stderr:
        'MockRunner: no interpreter is bundled for custom code. Load a sample snippet or switch Mock Mode off.',
      timed_out: false,
    }
  }

  switch (family) {
    case 'off-by-one':
      return runOffByOne(code, input)
    case 'mutable-default':
      return runMutableDefault(code, input)
    case 'floor-division':
      return runFloorDivision(code, input)
    case 'falsy-zero':
      return runFalsyZero(code, input)
  }
}

export async function mockVerify(request: VerifyRequest): Promise<VerifyResult> {
  await delay(VERIFY_LATENCY_MS)
  const matched = outputsMatch(request.prediction, request.actual_output)
  const family = detectFamily(request.code)

  if (matched) {
    return {
      matched: true,
      feedback:
        'Your prediction agrees with the interpreter on this counterexample, so your mental model holds for this case.',
    }
  }

  const reason =
    family && isBuggy(family, request.code)
      ? MISMATCH_REASONS[family]
      : 'Compare the two panes line by line to see exactly where they diverge.'
  return {
    matched: false,
    feedback: `The interpreter disagrees with your prediction on this counterexample. ${reason}`,
  }
}
