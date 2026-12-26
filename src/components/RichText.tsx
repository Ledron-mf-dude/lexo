import type { ReactNode } from 'react'

const BOLD = /(\*\*[^*]+\*\*)/
// An example in italics may hold a bold part: *bus**qu**e*.
const ITALIC = /((?<!\*)\*(?!\*)(?:[^*]|\*\*[^*]+\*\*)+\*(?!\*))/

function bold(text: string, key: string): ReactNode[] {
  return text.split(BOLD).map((part, i) =>
    part.length > 4 && part.startsWith('**') && part.endsWith('**') ? (
      <strong key={`${key}.${i}`} className="font-semibold">
        {part.slice(2, -2)}
      </strong>
    ) : (
      part
    ),
  )
}

/** Explanation text with *examples* in italics and **bold** parts, the way the articles write them. */
export default function RichText({ text }: { text: string }): ReactNode {
  return text.split(ITALIC).map((part, i) =>
    part.length > 2 && part.startsWith('*') && part.endsWith('*') && !part.startsWith('**') ? (
      <em key={i} className="text-white/85">
        {bold(part.slice(1, -1), String(i))}
      </em>
    ) : (
      bold(part, String(i))
    ),
  )
}
