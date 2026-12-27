import { Fragment } from 'react'

interface InlineCodeProps {
  text: string
}

export function InlineCode({ text }: InlineCodeProps) {
  return (
    <>
      {text.split(/(`[^`]+`)/g).map((part, index) => {
        if (part.length > 1 && part.startsWith('`') && part.endsWith('`')) {
          return (
            <code
              key={index}
              className="rounded bg-background/80 px-1 py-0.5 font-mono text-[0.86em] text-foreground ring-1 ring-border/70"
            >
              {part.slice(1, -1)}
            </code>
          )
        }
        return <Fragment key={index}>{part}</Fragment>
      })}
    </>
  )
}
