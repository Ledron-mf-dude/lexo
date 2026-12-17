import { createElement, Fragment, type ReactNode } from 'react'
import { t, type MessageKey } from './index'

/** A parameter of `tr`: text, a number, an element, or for a tag `<b>…</b>` of the message a function of its text. */
export type RichParam = string | number | ReactNode | ((text: string) => ReactNode)

const MARK = (i: number) => `\uE000${i}\uE001`

/**
 * A message with elements in it: `tr('words.added', { n: 3, b: (s) => <b>{s}</b>, link: <Link …/> })`.
 * - `{link}` takes an element (or text) parameter;
 * - `<b>text</b>` in the message calls the function parameter `b` with the translated text (tags do not nest).
 * Plain text and numbers work as in `t()`, plurals and selects included.
 */
export function tr(key: MessageKey, params: Record<string, RichParam> = {}): ReactNode {
  const nodes: ReactNode[] = []
  const plain: Record<string, string | number> = {}
  for (const [name, value] of Object.entries(params)) {
    if (typeof value === 'string' || typeof value === 'number') plain[name] = value
    else if (typeof value !== 'function') {
      plain[name] = MARK(nodes.length)
      nodes.push(value)
    }
  }
  const text = t(key, plain)
  const out: ReactNode[] = []
  // Tags first: <name>inner</name> with a function parameter of that name.
  const tag = /<(\w+)>([\s\S]*?)<\/\1>/g
  let last = 0
  let m: RegExpExecArray | null
  const pushText = (s: string) => {
    for (const piece of s.split(/(\uE000\d+\uE001)/)) {
      if (!piece) continue
      const mark = piece.match(/^\uE000(\d+)\uE001$/)
      out.push(mark ? nodes[Number(mark[1])] : piece)
    }
  }
  while ((m = tag.exec(text))) {
    pushText(text.slice(last, m.index))
    const render = params[m[1]]
    out.push(typeof render === 'function' ? (render as (s: string) => ReactNode)(m[2]) : m[2])
    last = m.index + m[0].length
  }
  pushText(text.slice(last))
  return out.map((node, i) => createElement(Fragment, { key: i }, node))
}
