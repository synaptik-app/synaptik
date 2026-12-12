// Threads (SPEC §8, D52): a side conversation about one block, or a code line or
// table row in it, held in a fork agent of its own that the person talks to in
// its view. After each of the agent's turns, its summary and a verdict are asked
// apart from it. A new reply keeps them, as threads on an earlier reply (#194).
// Plain data in, prompts, labels and summaries out.

import { partsOf, partSource, quote } from './blocks'
import { lineReference } from './compile'
import { EARLIER, FIRST_PROMPT, PART, PREVIOUS, REPLACED, SUMMARY_REQUEST, SWITCH_OFF_SET, SWITCH_ON_SET, SWITCH_UNSET } from './prompts'

// Who said it: the person, in the agent's view, or the agent.
export type ThreadTurn = { role: 'person' | 'agent'; text: string }

// What a thread is about, by its key: a block ("3"), or a code line or table row
// in one ("3.5"). The agent reads the whole block and which part; the view shows
// the part alone.
export type Anchor = { block: string; part?: { source: string; text: string; reference: string } }

// Kept under an id of Synaptik's own (#194), not by the block's position: a new
// reply's block 3 is another block.
export type Thread = {
  // Where it is in its reply: a block ("3"), or a line or row in one ("3.5").
  key: string
  // What it is about, kept with it, so it needs no reply on screen.
  anchor: Anchor
  // Its agent; replaced when Claude Code dropped it, on the reply under review.
  agentId?: string
  // On a reply before the one under review.
  isEarlier?: boolean
  // The conversation as text, what seeds a replacement agent: on the reply under
  // review only, since only there is an agent replaced.
  turns?: ThreadTurn[]
  // Its agent's first turn, its "ready" line: its view draws the block above it.
  ready?: string
  // Its agent's latest answer: its view hangs the summary under it.
  latest?: string
  // How many answers its agent gave after the ready line.
  answers: number
  // Whether its summary goes into the review: the last verdict until the person
  // sets the switch.
  included: boolean
  // Whether the person set the switch: a verdict then leaves it alone.
  isIncludeSet: boolean
  summary?: string
  // How many answers the summary covers.
  summarizedAt: number
}

export function newThread(key: string, anchor: Anchor): Thread {
  return { key, anchor, turns: [], answers: 0, included: false, isIncludeSet: false, summarizedAt: 0 }
}

// A new thread's id: one more than the highest so far.
export function nextThreadId(threads: Readonly<Record<string, Thread>>): string {
  const top = Math.max(0, ...Object.keys(threads).map(id => Number(id.replace(/^t/, '')) || 0))
  return `t${top + 1}`
}

// The threads on the reply under review, by their key in it.
export function threadsByKey(threads: Readonly<Record<string, Thread>>): Record<string, Thread> {
  const out: Record<string, Thread> = {}
  for (const t of Object.values(threads)) if (!t.isEarlier) out[t.key] = t
  return out
}

// The id of the thread on a key of the reply under review.
export function threadIdOf(threads: Readonly<Record<string, Thread>>, key: string): string | undefined {
  return Object.entries(threads).find(([, t]) => !t.isEarlier && t.key === key)?.[0]
}

// The id of the thread an agent holds.
export function threadIdByAgent(threads: Readonly<Record<string, Thread>>, agentId: string): string | undefined {
  return Object.entries(threads).find(([, t]) => t.agentId === agentId)?.[0]
}

// A new reply: every thread with an agent is kept, as a thread on an earlier
// reply, switched off with its switch back to the verdict's, its conversation's
// text dropped (#194).
export function keptForNewReply(threads: Readonly<Record<string, Thread>>): Record<string, Thread> {
  const out: Record<string, Thread> = {}
  for (const [id, t] of Object.entries(threads)) {
    if (!t.agentId) continue
    const { turns: _, ...rest } = t
    out[id] = { ...rest, isEarlier: true, included: false, isIncludeSet: false }
  }
  return out
}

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
export function firstPrompt(thread: Thread): string {
  const turns = thread.turns ?? []
  const so = turns.length > 0 ? fill(REPLACED, { thread: transcript(turns) }) : ''
  return fill(FIRST_PROMPT, { block: thread.anchor.block, part: partOf(thread.anchor), thread: so })
}

// What is asked after the agent's own conversation for its summary and verdict
// (`$.model.complete({ from })`): the rules, the summary the person saw last,
// and the switch as it stands. On an
// earlier reply, Context also says what the block proposed, it being out of view.
export function summaryRequest(thread: Thread): string {
  const switchState = !thread.isIncludeSet ? SWITCH_UNSET : thread.included ? SWITCH_ON_SET : SWITCH_OFF_SET
  const { part } = thread.anchor
  return fill(SUMMARY_REQUEST, {
    part: part ? `${part.reference} of the block` : 'the block',
    earlier: thread.isEarlier ? `\n\n${EARLIER}` : '',
    previous: thread.summary?.trim() ? `\n\n${fill(PREVIOUS, { summary: thread.summary.trim() })}` : '',
    switch: switchState,
  })
}

export type Summary = { summary?: string; verdict?: 'include' | 'exclude' }

const SUMMARY = /<summary>([\s\S]*?)<\/summary>/
const VERDICT = /<verdict>\s*(include|exclude)\s*<\/verdict>/

// A section label run on after a sentence's end, as in "…again. Actions: Use…":
// put back at the start of its own line.
const RUN_ON_SECTION = /([.!?)])[ \t]+(?=(?:Context|Decisions|Actions|Open questions):)/g

// The answer to the summary request: the summary, each section on a line of its
// own, and the verdict with it.
export function parseSummary(raw: string): Summary {
  const summary = raw.match(SUMMARY)
  const verdict = raw.match(VERDICT)
  return {
    ...(summary ? { summary: summary[1]!.trim().replace(RUN_ON_SECTION, '$1\n') } : {}),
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

// A turn added to the thread: an answer is counted and kept as the latest; the
// text joins the conversation on the reply under review.
export function withTurn(thread: Thread, role: ThreadTurn['role'], text: string): Thread {
  const t = text.trim()
  if (!t) return thread
  const turns = thread.isEarlier ? thread.turns : [...(thread.turns ?? []), { role, text: t }]
  const answered = role === 'agent' ? { answers: thread.answers + 1, latest: t } : {}
  return { ...thread, ...answered, ...(turns ? { turns } : {}) }
}

// Whether the thread has its first answer: until then there's nothing to
// include, so there is no switch (#270).
export function hasAnswer(thread: Thread): boolean {
  return thread.answers > 0
}

// Whether a summary should be asked now: switched on, and none covers the
// thread yet, or the one there is empty.
export function needsSummary(thread: Thread): boolean {
  if (!thread.included || !hasAnswer(thread)) return false
  return thread.answers > thread.summarizedAt || !thread.summary
}

const sent = (t: Thread) => t.included && (t.summary?.trim() ?? '') !== ''

// What the review sends for the reply under review, by key: each included
// thread's summary.
export function summaries(threads: Readonly<Record<string, Thread>>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const t of Object.values(threads)) if (!t.isEarlier && sent(t)) out[t.key] = t.summary!.trim()
  return out
}

// What the review sends for threads on earlier replies, oldest first: each
// included one's summary, led by where it came from (#194).
export function earlierSummaries(threads: Readonly<Record<string, Thread>>): { lead: string; summary: string }[] {
  return Object.entries(threads)
    .filter(([, t]) => t.isEarlier && sent(t))
    .sort(([a], [b]) => Number(a.replace(/^t/, '')) - Number(b.replace(/^t/, '')))
    .map(([, t]) => ({ lead: earlierLead(t), summary: t.summary!.trim() }))
}

// `On your earlier reply ("Use Redis for the..."), block 2 line 3`
export function earlierLead(thread: Thread): string {
  const [block] = thread.key.split('.')
  const part = thread.anchor.part?.reference.match(/^(line|row) \d+/)?.[0]
  const words = quote(thread.anchor.part?.text ?? thread.anchor.block, 5)
  return `On your earlier reply ("${words}"), block ${Number(block) + 1}${part ? ` ${part}` : ''}`
}

// How many threads the review sends, on this reply and earlier ones.
export function includedCount(threads: Readonly<Record<string, Thread>>): number {
  return Object.values(threads).filter(sent).length
}

// The included threads a clear takes out of the review (threads by key), as the tray's clear
// takes marks (src/tray.ts, clearBlock): a line's own; on a block, its own if
// it has a mark or an included thread, else every one on its lines.
export function clearedThreads(threads: Readonly<Record<string, Thread>>, hasMark: boolean, index: number | string): string[] {
  const included = (key: string) => threads[key]?.included === true
  if (typeof index === 'string' || hasMark || included(String(index))) return included(String(index)) ? [String(index)] : []
  return Object.keys(threads).filter(key => key.startsWith(`${index}.`) && included(key))
}

// A block has a thread once its agent was started (threads by key).
export function hasThread(threads: Readonly<Record<string, Thread>>, key: number | string): boolean {
  return threads[String(key)]?.agentId !== undefined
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
// above it (D52). Inside a fenced block, exact text, a line keeps its
// indentation and is only cut where it runs past the width.
export function quoted(text: string, width: number): string {
  const room = Math.max(10, width - 2)
  const rows: string[] = []
  const cut = (line: string) => {
    let rest = [...line]
    while (rest.length > room) {
      rows.push(rest.slice(0, room).join(''))
      rest = rest.slice(room)
    }
    rows.push(rest.join(''))
  }
  let isFenced = false
  for (const line of text.trim().split('\n')) {
    const isFence = /^\s*(```|~~~)/.test(line)
    if (isFenced || isFence) {
      cut(line.trimEnd())
      if (isFence) isFenced = !isFenced
      continue
    }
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
  return `▸ back to discussion${count > 1 ? ` · ${count} threads` : ''}`
}

// What the person typed in an agent's view, as its conversation stores it:
// typed while it ran, Claude Code wraps it ("The user sent a new message while
// you were working: … This is how Claude Code surfaces …"), and the words alone
// are taken out. Kept whole when the wrapping isn't recognised.
const MID_TURN = /^The user sent a new message while you were working:\n([\s\S]*?)\n\nThis is how Claude Code surfaces[\s\S]*$/

export function typedInView(text: string): string {
  return (text.match(MID_TURN)?.[1] ?? text).trim()
}
