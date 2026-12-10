// Threads (SPEC §8, D52): a side conversation about one block, or a code line or
// table row in it, held in a fork agent of its own that the person talks to in
// its view. After each of the agent's turns, its summary and a verdict are asked
// apart from it. Plain data in, prompts, labels and summaries out.

import { partsOf, partSource, quote } from './blocks'
import { lineReference } from './compile'
import { FIRST_PROMPT, INCLUDED_ANYWAY, PART, REPLACED, SUMMARY_REQUEST, SWITCH_OFF_SET, SWITCH_UNSET } from './prompts'

// Who said it: the person, in the agent's view, or the agent.
export type ThreadTurn = { role: 'person' | 'agent'; text: string }

export type Thread = {
  // Its agent in `$.agent.list()`; replaced when Claude Code dropped it.
  agentId?: string
  // The conversation as text: what seeds a replacement agent, and what the
  // summary is over.
  turns: ThreadTurn[]
  // Whether its summary goes into the review: the last verdict until the person
  // sets the switch.
  included: boolean
  // Whether the person set the switch: a verdict then leaves it alone.
  isIncludeSet: boolean
  summary?: string
  // How many turns the summary covers.
  summarizedAt: number
  // Its agent's first turn, its "ready" line: its view draws the block above it.
  ready?: string
}

export const NEW_THREAD: Thread = { turns: [], included: false, isIncludeSet: false, summarizedAt: 0 }

// What a thread is about, by its key: a block ("3"), or a code line or table row
// in one ("3.5"). The agent reads the whole block and which part; the view shows
// the part alone.
export type Anchor = { block: string; part?: { source: string; text: string; reference: string } }

export function anchorOf(block: string, key: string): Anchor | undefined {
  const [, line] = key.split('.')
  if (line === undefined) return { block }
  const n = Number(line)
  const parts = partsOf(block)
  const source = partSource(block, n)
  const text = parts?.lines[n]
  if (!parts || source === undefined || text === undefined) return undefined
  return { block, part: { source, text, reference: lineReference(parts.kind, n, text) } }
}

const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{\{(\w+)\}\}/g, (_, name: string) => values[name] ?? '')

const partOf = (anchor: Anchor) => (anchor.part ? fill(PART, { reference: anchor.part.reference }) : '')

const SPEAKER: Record<ThreadTurn['role'], string> = { person: 'Person', agent: 'You' }
const transcript = (turns: readonly ThreadTurn[]) => turns.map(t => `${SPEAKER[t.role]}: ${t.text}`).join('\n\n')

// What the thread's agent is started with: the block, which part, and, for one
// replacing an agent Claude Code dropped, the thread so far. Nothing asks it for
// a format: it just talks.
export function firstPrompt(anchor: Anchor, thread: Thread): string {
  const so = thread.turns.length > 0 ? fill(REPLACED, { thread: transcript(thread.turns) }) : ''
  return fill(FIRST_PROMPT, { block: anchor.block, part: partOf(anchor), thread: so })
}

// What is asked after the agent's own conversation for its summary and verdict
// (`$.model.complete({ from })`): the rules, and the switch as it stands.
export function summaryRequest(anchor: Anchor, thread: Thread): string {
  const switchState = !thread.isIncludeSet ? SWITCH_UNSET : thread.included ? INCLUDED_ANYWAY : SWITCH_OFF_SET
  return fill(SUMMARY_REQUEST, { part: anchor.part ? anchor.part.reference : 'the block', switch: switchState })
}

export type Summary = { summary?: string; verdict?: 'include' | 'exclude' }

const SUMMARY = /<summary>([\s\S]*?)<\/summary>/
const VERDICT = /<verdict>\s*(include|exclude)\s*<\/verdict>/

// The answer to the summary request: the summary, and the verdict with it.
export function parseSummary(raw: string): Summary {
  const summary = raw.match(SUMMARY)
  const verdict = raw.match(VERDICT)
  return {
    ...(summary ? { summary: summary[1]!.trim() } : {}),
    ...(summary && verdict ? { verdict: verdict[1] as 'include' | 'exclude' } : {}),
  }
}

// The thread with a summary over `at` turns: the verdict sets the switch unless
// the person set it. A summary older than the one held is dropped.
export function withSummary(thread: Thread, s: Summary, at: number): Thread {
  if (s.summary === undefined || at < thread.summarizedAt) return thread
  const included = thread.isIncludeSet || s.verdict === undefined ? thread.included : s.verdict === 'include'
  return { ...thread, summary: s.summary, summarizedAt: at, included }
}

// A turn added to the thread's conversation.
export function withTurn(thread: Thread, role: ThreadTurn['role'], text: string): Thread {
  const t = text.trim()
  return t ? { ...thread, turns: [...thread.turns, { role, text: t }] } : thread
}

// Whether the thread has its first answer: until then there's nothing to
// include, so there is no switch (#270).
export function hasAnswer(thread: Thread): boolean {
  return thread.turns.some(t => t.role === 'agent')
}

// Whether a summary should be asked now: switched on, and none covers the
// thread yet, or the one there is empty.
export function needsSummary(thread: Thread): boolean {
  if (!thread.included || !hasAnswer(thread)) return false
  return thread.turns.length > thread.summarizedAt || !thread.summary
}

// What the review sends, by block: each included thread's summary.
export function summaries(threads: Readonly<Record<string, Thread>>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, t] of Object.entries(threads)) if (t.included && t.summary?.trim()) out[key] = t.summary.trim()
  return out
}

// The included threads a clear takes out of the review, as the tray's clear
// takes marks (src/tray.ts, clearBlock): a line's own; on a block, its own if
// it has a mark or an included thread, else every one on its lines.
export function clearedThreads(threads: Readonly<Record<string, Thread>>, hasMark: boolean, index: number | string): string[] {
  const included = (key: string) => threads[key]?.included === true
  if (typeof index === 'string' || hasMark || included(String(index))) return included(String(index)) ? [String(index)] : []
  return Object.keys(threads).filter(key => key.startsWith(`${index}.`) && included(key))
}

// A block has a thread once its agent was started.
export function hasThread(threads: Readonly<Record<string, Thread>>, key: number | string): boolean {
  const t = threads[String(key)]
  return t !== undefined && (t.agentId !== undefined || t.turns.length > 0)
}

// A marked part's thread stays out of the review unless the person switched it
// on themselves: a verdict only sets the switch's default, and never overrides
// a mark (#238).
export function markFirst(thread: Thread, isMarked: boolean): Thread {
  return isMarked && thread.included && !thread.isIncludeSet ? { ...thread, included: false } : thread
}

// The agent's label, its `description` in the agent list and `/tasks`: where,
// and a few words of what. `❝ block 2 · retry: sync throws`, `❝ block 4 line 3 ·
// …`. Blocks are counted from 1, as the band counts them.
export function agentLabel(anchor: Anchor, key: string): string {
  const [block] = key.split('.')
  const part = anchor.part?.reference.match(/^(line|row) \d+/)?.[0]
  const where = `block ${Number(block) + 1}${part ? ` ${part}` : ''}`
  return `❝ ${where} · ${quote(anchor.part?.text ?? anchor.block, 5)}`
}

// What stands under the latest reply in place of a summary the review won't
// send: the switch's own glyph (D52).
export function fateLabel(thread: Thread): string {
  return thread.included ? '✓ included in the review' : '○ not included in the review'
}

// A summary as a quote: each line wrapped to `width` columns, words kept whole
// where they fit, and every row led by a bar, so it reads apart from the answer
// above it (D52).
export function quoted(text: string, width: number): string {
  const room = Math.max(10, width - 2)
  const rows: string[] = []
  for (const line of text.trim().split('\n')) {
    let row = ''
    for (const word of line.split(' ')) {
      if (row && [...row].length + 1 + [...word].length > room) {
        rows.push(row)
        row = ''
      }
      let rest = word
      while ([...rest].length > room) {
        if (row) rows.push(row)
        row = ''
        rows.push([...rest].slice(0, room).join(''))
        rest = [...rest].slice(room).join('')
      }
      row = row ? `${row} ${rest}` : rest
    }
    rows.push(row)
  }
  return rows.map(r => `│ ${r}`.trimEnd()).join('\n')
}

// The band's offer after a discuss from the reply, with how many threads there
// are when more than one.
export function offerLabel(count: number): string {
  return `▸ open its thread${count > 1 ? ` · ${count} threads` : ''}`
}

// What the person typed in an agent's view, as its conversation stores it:
// typed while it ran, Claude Code wraps it ("The user sent a new message while
// you were working: … This is how Claude Code surfaces …"), and the words alone
// are taken out. Kept whole when the wrapping isn't recognised.
const MID_TURN = /^The user sent a new message while you were working:\n([\s\S]*?)\n\nThis is how Claude Code surfaces[\s\S]*$/

export function typedInView(text: string): string {
  return (text.match(MID_TURN)?.[1] ?? text).trim()
}
