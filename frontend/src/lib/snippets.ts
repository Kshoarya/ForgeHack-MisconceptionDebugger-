import type { SampleSnippet } from '@/lib/types'

export const SAMPLE_SNIPPETS: SampleSnippet[] = [
  {
    id: 'off-by-one',
    name: 'Off-by-one loop',
    description: 'Counting evens, but the first element never gets checked.',
    code: `def count_even(numbers):
    total = 0
    for i in range(1, len(numbers)):
        if numbers[i] % 2 == 0:
            total += 1
    return total


numbers = [int(x) for x in input().split()]
print(count_even(numbers))
`,
  },
  {
    id: 'mutable-default',
    name: 'Mutable default argument',
    description: 'A default list that quietly survives between calls.',
    code: `def add_item(item, items=[]):
    items.append(item)
    return items


first = input()
second = input()
print(add_item(first))
print(add_item(second))
`,
  },
  {
    id: 'floor-division',
    name: 'Integer vs. float division',
    description: 'An average that loses its decimal part to //.',
    code: `scores = [int(x) for x in input().split()]

total = 0
for score in scores:
    total += score

average = total // len(scores)
print(f"Average: {average}")
`,
  },
  {
    id: 'falsy-zero',
    name: 'Falsy zero default',
    description: 'A limit of 0 is silently swapped for the default.',
    code: `def take(items, n=None):
    if not n:
        n = 5
    return items[:n]


limit = int(input())
print(take([1, 2, 3, 4, 5, 6], limit))
`,
  },
]

export function getSnippet(id: string | null): SampleSnippet | undefined {
  return SAMPLE_SNIPPETS.find((snippet) => snippet.id === id)
}
