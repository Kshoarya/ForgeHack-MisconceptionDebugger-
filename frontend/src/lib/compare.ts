import type { VerifyResult } from '@/lib/types'

export function normalizeOutput(value: string): string {
  return value
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[“”"]/g, "'").replace(/\s+/g, ' ').trim())
    .join('\n')
    .trim()
}

export function outputsMatch(prediction: string, actualOutput: string): boolean {
  return normalizeOutput(prediction) === normalizeOutput(actualOutput)
}

export function localVerify(prediction: string, actualOutput: string): VerifyResult {
  if (outputsMatch(prediction, actualOutput)) {
    return {
      matched: true,
      feedback:
        'Your prediction agrees with the interpreter. This verdict was computed locally because the /verify endpoint could not be reached.',
    }
  }
  return {
    matched: false,
    feedback:
      'The interpreter disagrees with your prediction here. This verdict was computed locally because the /verify endpoint could not be reached.',
  }
}
