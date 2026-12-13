// No session, no mock `$`: a thread in, prompts, labels and summaries out (D52).

import { expect, test } from 'claude-code/testing'

import {
  agentLabel,
  anchorOf,
  clearedThreads,
  earlierLead,
  earlierSummaries,
  fateLabel,
  firstPrompt,
  hasAnswer,
  hasThread,
  includedCount,
  keptForNewReply,
  markFirst,
  needsSummary,
  newThread,
  nextThreadId,
  offerLabel,
  parseSummary,
  quoted,
  summaries,
  summaryRequest,
  threadIdByAgent,
  threadIdOf,
  threadsByKey,
  typedInView,
  withSummary,
  withTurn,
} from './threads'
import type { Thread } from './threads'

const NEW_THREAD = newThread('1', { block: 'Use Redis' })

const talked: Thread = {
  ...NEW_THREAD,
  agentId: 'agent-1',
  turns: [
    { role: 'person', text: 'why not memcached?' },
    { role: 'agent', text: 'No persistence.' },
  ],
  latest: 'No persistence.',
  answers: 1,
}

const CODE = '```ts\nconst a = 1\nconst b = 2\n```'
const TABLE = '| Option | Latency |\n|---|---|\n| Redis | low |\n| Postgres | medium |'

test('the agent starts with the block and no format to follow', () => {
  const prompt = firstPrompt(NEW_THREAD)
  expect(prompt).toContain('"""\nUse Redis\n"""')
  expect(prompt).toContain("reply with one short sentence alone, that you're ready")
  // Told of the summary written apart from it, which it can't see.
  expect(prompt).toContain("You don't write it and can't see it")
  // A conversation, not a task to report on.
  expect(prompt).toContain("don't restate your task")
  expect(prompt).not.toContain('<summary>')
  expect(prompt).not.toContain('The thread so far')
})

test('an agent replacing a dropped one starts with the thread so far', () => {
  const prompt = firstPrompt(talked)
  expect(prompt).toContain('The thread so far, with an earlier agent that is gone')
  expect(prompt).toContain('Person: why not memcached?\n\nYou: No persistence.')
})

test('a thread on a line tells the agent which line, with the whole block', () => {
  const prompt = firstPrompt(newThread('3.1', anchorOf(CODE, '3.1')!))
  expect(prompt).toContain('const a = 1\nconst b = 2')
  expect(prompt).toContain('The thread is about line 2: "const b = 2" of this block')
  expect(firstPrompt(newThread('3', { block: CODE }))).not.toContain('The thread is about')
})

test('the summary request carries the rules, the two tags and the switch as it stands', () => {
  const unset = summaryRequest(talked)
  expect(unset).toContain("for the person's next prompt to you in the main conversation")
  expect(unset).toContain('<verdict>include</verdict> or <verdict>exclude</verdict>')
  expect(unset).toContain('Your verdict sets whether')
  // Specific: the person's own words first, one point per change, no context that only says what was asked.
  expect(unset).toContain('If the person said in the discussion what the summary should hold')
  expect(unset).toContain('Context: always.')
  expect(unset).toContain('about the block, for the main conversation')
  expect(unset).toContain('Not its outcome, which is the Decisions and Actions')
  expect(unset).toContain('impersonal, with no "I" or "you"')
  expect(unset).toContain('never under Decisions as well')
  expect(unset).toContain('is a "(suggested)" Action, not a question too')
  expect(unset).toContain('one point per change, never several folded into one, even when they were proposed together')
  expect(unset).toContain('including the options considered and rejected')
  expect(unset).toContain('"(suggested)"')
  expect(unset).toContain('"(I\'ll do this)"')
  expect(unset).toContain('as a short fenced block, written exactly as agreed')
  expect(unset).toContain('Exclude when it holds only Context')
  expect(summaryRequest({ ...talked, isIncludeSet: true, included: true })).toContain('it is sent even when it holds only Context')
  expect(summaryRequest({ ...talked, isIncludeSet: true, included: false })).toContain('The person left this out of their review for now.')
  expect(summaryRequest({ ...talked, key: '3.1', anchor: anchorOf(CODE, '3.1')! })).toContain('about line 2: "const b = 2" of the block')
  expect(unset).not.toContain('one of your earlier replies')
})

test('the summary request carries the summary the person saw last, to change', () => {
  expect(summaryRequest(talked)).not.toContain('<previous>')
  const request = summaryRequest({ ...talked, summary: 'Actions: Add a TTL.' })
  expect(request).toContain('<previous>\nActions: Add a TTL.\n</previous>')
  expect(request).toContain('when the person asked to change the summary, change this version')
})

test('#194: on an earlier reply, Context also says what the block proposed', () => {
  const request = summaryRequest({ ...talked, isEarlier: true })
  expect(request).toContain('This block is from one of your earlier replies')
  expect(request).toContain('in Context, also say in a few words what the block proposed')
})

test('a summary answer splits into the summary and the verdict', () => {
  expect(parseSummary('<summary>\nActions: Add a TTL.\n</summary>\n<verdict>include</verdict>')).toEqual({ summary: 'Actions: Add a TTL.', verdict: 'include' })
  expect(parseSummary('<summary></summary><verdict>exclude</verdict>')).toEqual({ summary: '', verdict: 'exclude' })
  // Two sections run together on one line: each goes back to a line of its own.
  expect(parseSummary('<summary>Context: I asked about admins. Actions: Use a 30-minute TTL.</summary>').summary).toBe(
    'Context: I asked about admins.\nActions: Use a 30-minute TTL.',
  )
  // A label word inside a sentence stays.
  expect(parseSummary('<summary>Context: I asked which Actions: none.</summary>').summary).toBe('Context: I asked which Actions: none.')
  // No summary, no verdict: the request failed to follow the form.
  expect(parseSummary('<verdict>include</verdict>')).toEqual({})
})

test("the verdict sets the switch until the person sets it", () => {
  const put = withSummary(talked, { summary: 'Actions: Add a TTL.', verdict: 'include' }, 2)
  expect(put.included).toBe(true)
  expect(withSummary(put, { summary: '', verdict: 'exclude' }, 4).included).toBe(false)
  // Set by the person, the verdict leaves it.
  expect(withSummary({ ...talked, isIncludeSet: true }, { summary: 'x', verdict: 'include' }, 2).included).toBe(false)
  expect(fateLabel(put)).toBe('✓ included in the review')
  expect(fateLabel(talked)).toBe('○ not included in the review')
})

test('a summary older than the one held is dropped', () => {
  const held = withSummary(talked, { summary: 'new', verdict: 'include' }, 4)
  expect(withSummary(held, { summary: 'old', verdict: 'exclude' }, 2)).toEqual(held)
  // An answer with no summary changes nothing.
  expect(withSummary(talked, {}, 2)).toEqual(talked)
})

test('a turn joins the thread; an empty one does not', () => {
  expect(withTurn(NEW_THREAD, 'person', '  why? ').turns).toEqual([{ role: 'person', text: 'why?' }])
  expect(withTurn(NEW_THREAD, 'agent', '  ')).toEqual(NEW_THREAD)
  // An answer is counted and kept as the latest.
  const answered = withTurn(talked, 'agent', ' Add a TTL. ')
  expect(answered.answers).toBe(2)
  expect(answered.latest).toBe('Add a TTL.')
  // On an earlier reply, no conversation text is kept.
  const earlier = withTurn({ ...keptForNewReply({ t1: talked }).t1! }, 'agent', 'Sure.')
  expect(earlier.turns).toBeUndefined()
  expect(earlier.answers).toBe(2)
})

test('#270: a thread has an answer once its agent answered, not before', () => {
  expect(hasAnswer(NEW_THREAD)).toBe(false)
  expect(hasAnswer(withTurn(NEW_THREAD, 'person', 'why?'))).toBe(false)
  expect(hasAnswer(talked)).toBe(true)
})

test('a summary is asked when switched on and none covers the thread', () => {
  expect(needsSummary(talked)).toBe(false)
  expect(needsSummary({ ...talked, included: true })).toBe(true)
  expect(needsSummary({ ...talked, included: true, summary: 'Actions: x', summarizedAt: 1 })).toBe(false)
  // An empty summary, switched on: one that sends something is asked.
  expect(needsSummary({ ...talked, included: true, summary: '', summarizedAt: 1 })).toBe(true)
  expect(needsSummary({ ...NEW_THREAD, included: true })).toBe(false)
})

test('only included threads with a summary are sent, by key', () => {
  const threads = {
    t1: { ...talked, key: '1', included: true, summary: 'Actions: Add a TTL.' },
    t2: { ...talked, key: '2', summary: 'x' },
    t3: { ...talked, key: '3', included: true, summary: '  ' },
    t4: { ...talked, key: '1', isEarlier: true, included: true, summary: 'Actions: y' },
  }
  expect(summaries(threads)).toEqual({ '1': 'Actions: Add a TTL.' })
  // The earlier one counts too.
  expect(includedCount(threads)).toBe(2)
})

test('a block has a thread once its agent started', () => {
  expect(hasThread({ '1': talked }, 1)).toBe(true)
  expect(hasThread({ '1': { ...NEW_THREAD, agentId: 'a' } }, '1')).toBe(true)
  expect(hasThread({ '1': NEW_THREAD }, 1)).toBe(false)
  expect(hasThread({}, 1)).toBe(false)
})

test('#194: threads are kept by an id of their own, found by key or agent', () => {
  const threads = { t1: { ...talked, key: '3', isEarlier: true }, t2: { ...talked, key: '3', agentId: 'agent-2' } }
  expect(nextThreadId({})).toBe('t1')
  expect(nextThreadId(threads)).toBe('t3')
  // The key is the reply under review's: an earlier reply's block 3 is another block.
  expect(threadIdOf(threads, '3')).toBe('t2')
  expect(threadsByKey(threads)).toEqual({ '3': threads.t2 })
  expect(threadIdByAgent(threads, 'agent-1')).toBe('t1')
})

test('#194: a new reply keeps the threads with an agent, switched off, their text dropped', () => {
  const kept = keptForNewReply({
    t1: { ...talked, included: true, isIncludeSet: true, summary: 'Actions: Add a TTL.' },
    t2: { ...NEW_THREAD },
  })
  expect(Object.keys(kept)).toEqual(['t1'])
  expect(kept.t1).toMatchObject({ isEarlier: true, included: false, isIncludeSet: false, summary: 'Actions: Add a TTL.', latest: 'No persistence.', answers: 1 })
  expect(kept.t1!.turns).toBeUndefined()
})

test('#194: an earlier thread is sent first, led by where it came from', () => {
  expect(earlierLead({ ...talked, key: '1', anchor: { block: 'Use Redis for the session cache, keyed by user.' } })).toBe(
    'On your earlier reply ("Use Redis for the session..."), block 2',
  )
  expect(earlierLead({ ...talked, key: '3.1', anchor: anchorOf(CODE, '3.1')! })).toBe('On your earlier reply ("const b = 2"), block 4 line 2')
  const threads = {
    t2: { ...talked, isEarlier: true, included: true, summary: 'Actions: b' },
    t1: { ...talked, isEarlier: true, included: true, summary: 'Actions: a' },
    t3: { ...talked, isEarlier: true, summary: 'Actions: off' },
    t4: { ...talked, included: true, summary: 'Actions: on this reply' },
  }
  expect(earlierSummaries(threads).map(e => e.summary)).toEqual(['Actions: a', 'Actions: b'])
})

test("the agent's label says where, and a few words of what", () => {
  expect(agentLabel({ block: 'Retry the request when the server answers 503, up to three times.' }, '1')).toBe('❝ block 2 · Retry the request when the...')
  expect(agentLabel(anchorOf(CODE, '3.1')!, '3.1')).toMatch(/^❝ block 4 line 2 · const b = 2/)
  expect(agentLabel(anchorOf(TABLE, '0.1')!, '0.1')).toMatch(/^❝ block 1 row 2 · /)
})

test("the band's offer counts the threads when there are several", () => {
  expect(offerLabel(1)).toBe('▸ back to discussion')
  expect(offerLabel(3)).toBe('▸ back to discussion · 3 threads')
})

test('a block key anchors on the block; a line key on that line, in its fences', () => {
  expect(anchorOf(CODE, '3')).toEqual({ block: CODE })
  expect(anchorOf(CODE, '3.1')).toEqual({
    block: CODE,
    part: { source: '```ts\nconst b = 2\n```', text: 'const b = 2', reference: 'line 2: "const b = 2"' },
  })
  expect(anchorOf(CODE, '3.2')).toBeUndefined()
  expect(anchorOf('Plain text.', '3.0')).toBeUndefined()
})

test("a table row anchors under its table's header", () => {
  expect(anchorOf(TABLE, '0.1')?.part).toEqual({
    source: '| Option | Latency |\n|---|---|\n| Postgres | medium |',
    text: 'Postgres · medium',
    reference: 'row 2: "Postgres · medium"',
  })
})

test("a clear takes out a line's own thread, or a block's, or else its lines'", () => {
  const on = { ...talked, included: true }
  const threads = { '3': on, '3.1': on, '3.2': on, '3.4': talked, '4.1': on }
  expect(clearedThreads(threads, false, '3.1')).toEqual(['3.1'])
  expect(clearedThreads(threads, false, 3)).toEqual(['3'])
  expect(clearedThreads({ '3.1': on }, true, 3)).toEqual([])
  expect(clearedThreads({ '3.1': on, '3.2': on, '3.4': talked, '4.1': on }, false, 3)).toEqual(['3.1', '3.2'])
})

test("a marked part's thread stays out unless the person switched it on themselves (#238)", () => {
  const byVerdict = { ...talked, included: true, isIncludeSet: false }
  expect(markFirst(byVerdict, true).included).toBe(false)
  expect(markFirst(byVerdict, false).included).toBe(true)
  expect(markFirst({ ...talked, included: true, isIncludeSet: true }, true).included).toBe(true)
})

test("what the person typed in an agent's view, unwrapped when Claude Code wrapped it", () => {
  expect(typedInView('The user sent a new message while you were working:\nstop that\n\nThis is how Claude Code surfaces it.')).toBe('stop that')
  expect(typedInView(' plain ')).toBe('plain')
})

test('a summary as a quote: wrapped to the width, a bar on every row', () => {
  expect(quoted('Context: I asked what retry does.', 80)).toBe('│ Context: I asked what retry does.')
  expect(quoted('Actions:\n- Add a delay\n- Rename times', 80)).toBe('│ Actions:\n│ - Add a delay\n│ - Rename times')
  expect(quoted('one two three four five', 15)).toBe('│ one two three\n│ four five')
  // A fenced block keeps its indentation.
  expect(quoted('Actions: Use this:\n```ts\nfunction f() {\n  return 1\n}\n```', 80)).toBe('│ Actions: Use this:\n│ ```ts\n│ function f() {\n│   return 1\n│ }\n│ ```')
  // A word longer than the room is cut, not left to overflow.
  expect(quoted('abcdefghijklmnop', 12).split('\n').every(r => [...r].length <= 12)).toBe(true)
})
