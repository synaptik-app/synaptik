// The review fixture (testbench/fixtures/review.md) and fullscreen's behaviour, as
// tests: the review in the reply itself (D41). Each block is a Client; a test
// clicks one and presses keys in it, as the person does. Manual only: how the
// terminal draws it, and Esc, which raises nothing a mod can see (#23).

import { expect, mock, test } from 'claude-code/testing'
import type { FoundElement } from 'claude-code/testing'

import {
  band,
  check,
  closed,
  ENGINE_DRAWING,
  focusMoves,
  fullscreen,
  log,
  opened,
  pane,
  promptBox,
  start,
  suggested,
  suggestions,
  synaptik,
  typeInPrompt,
} from './engine'

const F = 'review'

// The plugin's type config has no timers; the test runtime does.
declare const setTimeout: (run: () => void, ms: number) => unknown
// Lets work a hook started without awaiting it run to the end.
const settled = () => new Promise<void>(resolve => setTimeout(() => resolve(), 0))

// The fixture's blocks, by index (headings are not blocks).
const LEAD = 0
const CACHE = 1
const KEY_BY_USER = 2
const EXPIRE = 3
const RATE_LIMIT = 4
const CODE = 5
const TABLE = 6

type Mounted = Awaited<ReturnType<typeof fullscreen>>

// The Client drawing block `index`, by its props: its key names the reply too.
async function block(ui: Mounted, index: number): Promise<string> {
  const clients = await ui.findAll({ type: 'Client' })
  const found = clients.find((c: FoundElement) => (c.props.props as { index: number }).index === index)
  if (!found) throw new Error(`no Client for block ${index}`)
  return String(found.key)
}

// A click on block `index`, then keys, all in that block: it keeps the
// keyboard for the whole review.
async function clickAndPress(ui: Mounted, index: number, keys: (string | { key: string; shift?: boolean; ctrl?: boolean })[] = []) {
  const into = await block(ui, index)
  await ui.pointer({ type: 'down', x: 4, y: 0, button: 'left', in: into })
  for (const k of keys) await ui.key({ ...(typeof k === 'string' ? { key: k } : k), in: into })
  return into
}

// ctrl+x tab: the band's ring lands on the first action, which starts a review.
// null: the ring leaves Synaptik's controls (Esc, the prompt).
function review($: Parameters<typeof start>[0], element: string | null = 'verb-accept') {
  return $.ui.focus({ component: 'AbovePrompt', requestId: 'band', element: element ?? undefined, origin: { kind: 'person' } })
}

// The key a band control is drawn under now: its base, and after a review has
// ended, its generation (`@<n>`).
async function bandKey(b: Awaited<ReturnType<typeof band>>, base: string, type = 'Button'): Promise<string> {
  const found = (await b.findAll({ type })).find((el: FoundElement) => String(el.key).split('@')[0] === base)
  if (!found) throw new Error(`no ${type} ${base} in the band`)
  return String(found.key)
}

// What the band's hint line shows: its messages, cycled by the hint Client.
async function hintLines(b: Awaited<ReturnType<typeof band>>): Promise<string[]> {
  const hint = (await b.findAll({ type: 'Client' })).find((el: FoundElement) => String(el.key).startsWith('band-hint'))
  return ((hint?.props.props as { messages?: string[] } | undefined)?.messages ?? [])
}

// Every value in a Client's props, deep: none may be undefined, or Claude Code
// refuses the tree and draws its own reply instead.
function hasMissing(value: unknown): boolean {
  if (value === undefined) return true
  if (Array.isArray(value)) return value.some(hasMissing)
  if (value && typeof value === 'object') return Object.values(value).some(hasMissing)
  return false
}

test('no navigator pane opens in fullscreen, and the band says how to start', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  // A pane opened at session start, before the mod knew, closes on its first
  // drawing; none opens after.
  const before = opened.length
  const p = await pane($, 'dock')
  await p.unmount()
  expect(closed).toContain('synaptik-map')
  const b = await band($)
  expect(await hintLines(b)).toEqual(['ctrl+x tab to review the reply', 'click here to review the reply'])
  expect(opened.length).toBe(before)
})

test('A click on any block selects that block', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  const ui = await fullscreen($, F)
  const clients = await ui.findAll({ type: 'Client' })
  // One Client per block; headings are drawn as plain Markdown.
  expect(clients.length).toBeGreaterThan(TABLE)
  expect((clients[0]!.props.props as { text: string }).text).not.toMatch(/^#/)
  for (const index of [CODE, TABLE, KEY_BY_USER]) {
    await clickAndPress(ui, index, ['a'])
  }
  await clickAndPress(ui, KEY_BY_USER, ['q'])
  await settled()
  // Taken (Tab): the box holds the whole review, the suggestion being short.
  const short = suggested()
  await ($ as unknown as { prompt: { change: (e: object) => Promise<unknown> } }).prompt.change({ origin: { kind: 'clear' }, text: short, cursor: short.length })
  await settled()
  expect(promptBox.text).toContain('✓ "npm run migrate"')
  expect(promptBox.text).toContain('✓ "table: Option · Latency"')
  expect(promptBox.text).toContain('✓ "key each entry by user"')
})

test('After a click, ↑/↓ and Home/End move between blocks', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  const ui = await fullscreen($, F)
  await clickAndPress(ui, RATE_LIMIT, ['up', 'up', 'x'])
  expect(suggested()).toContain('✗ "key each entry by user"')
  await clickAndPress(ui, RATE_LIMIT, ['home', 'a'])
  expect(suggested()).toContain('✓ "Reviewing in detail, past the smoke test')
  const b = await band($)
  expect((await hintLines(b))[0]).toMatch(/^Block 1 of \d+ · ↑↓ blocks/)
})

test('←/→ walk the menu under the selected block', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  const ui = await fullscreen($, F)
  // From accept: → reject, → comment, ← reject; ⏎ applies reject.
  await clickAndPress(ui, CACHE, ['right', 'right', 'left', 'return'])
  expect(suggested()).toBe('✗ "1. Cache sessions in Redis"')
})

test('a / x / c / d act directly on the selected block', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  const ui = await fullscreen($, F)
  await clickAndPress(ui, CACHE, ['a', 'down', 'x', 'down', 'd'])
  expect(suggested()).toBe(['✓ "1. Cache sessions in Redis"', '    ✗ "key each entry by user"'].join('\n'))
  expect(await log($)).not.toContain('discuss failed')
})

test('c opens a comment under the block, dim, with a cursor', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  const ui = await fullscreen($, F)
  await clickAndPress(ui, EXPIRE, ['c', 't', 'o', 'o', 'space', 'l', 'o', 'n', 'g', 'home', 'delete', 'end', 'backspace', 'return'])
  expect(suggested()).toBe(['"1. Cache sessions in Redis"', '    ✎ "expire after 5 minutes" → oo lon'].join('\n'))
})

test('In a comment, backslash then ⏎ starts a new line', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  const ui = await fullscreen($, F)
  await clickAndPress(ui, RATE_LIMIT, ['c', 'a', '\\', 'return', 'b', 'up', 'down', 'return'])
  const lead = '✎ "2. Rate-limit the login endpoint" → '
  expect(suggested()).toContain(`${lead}a\n${' '.repeat(lead.length)}b`)
  // ↓ staged it and moved on; Backspace on an empty comment cancels it.
  await clickAndPress(ui, RATE_LIMIT, ['c', 'backspace', 'backspace', 'backspace', 'backspace'])
  expect(suggested()).not.toContain('Rate-limit')
})

test('A paste while a comment is open goes into the comment', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  const ui = await fullscreen($, F)
  const into = await clickAndPress(ui, CACHE, ['c', 'a'])
  await typeInPrompt($, 'pasted', null)
  expect(promptBox.text).toBe('')
  // The block draws the hooks' review again: the paste is in its comment.
  const again = await fullscreen($, F)
  await again.key({ key: 'return', in: into })
  expect(suggested()).toBe('✎ "1. Cache sessions in Redis" → apasted')
})

test('c on a commented block reopens its text', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  const ui = await fullscreen($, F)
  await clickAndPress(ui, CACHE, ['c', 'h', 'i', 'return', 'c', '!', 'return'])
  expect(suggested()).toBe('✎ "1. Cache sessions in Redis" → hi!')
})

test('Typing in the prompt ends the review', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  const ui = await fullscreen($, F)
  await clickAndPress(ui, CACHE, ['c', 'h'])
  for (const c of await ui.findAll({ type: 'Client' })) expect(hasMissing(c.props.props)).toBe(false)
  await typeInPrompt($, 'x')
  // The reply is plain again: its text can be selected.
  const after = await fullscreen($, F)
  expect(await after.findAll({ type: 'Client' })).toEqual([])
  // ctrl+x tab starts a review again, and a click works.
  await review($)
  const again = await fullscreen($, F)
  await clickAndPress(again, RATE_LIMIT, ['x'])
  expect(suggested()).toContain('✗ "2. Rate-limit the login endpoint"')
})

test('The suggestion in the prompt box follows every mark', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  const ui = await fullscreen($, F)
  await clickAndPress(ui, CACHE, ['a'])
  expect(suggested()).toBe('✓ "1. Cache sessions in Redis"')
  await typeInPrompt($, 'x')
  const before = suggestions.length
  // A clear: raised as Claude Code raises it (the test's `$` lists no such call).
  await ($ as unknown as { prompt: { change: (e: object) => Promise<unknown> } }).prompt.change({ origin: { kind: 'clear' }, text: '', cursor: 0 })
  await settled()
  expect(suggestions.length).toBe(before + 1)
  expect(suggested()).toBe('✓ "1. Cache sessions in Redis"')
})

test('A long suggestion shows 3 lines, in a review and after it', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  const ui = await fullscreen($, F)
  for (const index of [CODE, TABLE, KEY_BY_USER]) await clickAndPress(ui, index, ['a'])
  expect(suggested().split('\n').length).toBe(4)
  expect(suggested()).toMatch(/\n… \(\+\d+ lines?\)$/)
  await clickAndPress(ui, KEY_BY_USER, ['q'])
  await settled()
  // Still short once the review ends: a suggestion shows only in an empty box.
  expect(suggested().split('\n').length).toBe(4)
  expect(suggested()).toMatch(/\n… \(\+\d+ lines?\)$/)
  // Taken, then cleared (ctrl+c): proposed short again.
  const short = suggested()
  const change = ($ as unknown as { prompt: { change: (e: object) => Promise<unknown> } }).prompt.change
  await change({ origin: { kind: 'clear' }, text: short, cursor: short.length })
  await settled()
  await change({ origin: { kind: 'clear' }, text: '', cursor: 0 })
  await settled()
  expect(suggested()).toBe(short)
})

test('Esc during a review, then Tab on the short suggestion', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  const ui = await fullscreen($, F)
  for (const index of [CODE, TABLE, KEY_BY_USER]) await clickAndPress(ui, index, ['a'])
  // Esc raises nothing. Tab: the box holds the suggestion, as a prompt.change.
  const short = suggested()
  await ($ as unknown as { prompt: { change: (e: object) => Promise<unknown> } }).prompt.change({ origin: { kind: 'clear' }, text: short, cursor: short.length })
  await settled()
  expect(promptBox.text).not.toContain('…')
  expect(promptBox.text).toContain('✓ "table: Option · Latency"')
})

test('ctrl+x tab starts a review', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  const b = await band($)
  // Review starts on the last block; k k moves up two, j back one.
  await b.press({ key: 'block-previous' })
  await b.press({ key: 'block-previous' })
  await b.press({ key: 'block-next' })
  await b.press({ key: 'verb-reject' })
  expect(suggested()).toMatch(/✗ "/)
  const legend = await band($)
  expect((await hintLines(legend))[0]).toMatch(/^Block \d+ of \d+ · j\/k blocks · ←→ actions/)
})

test('the band ring never stops on j / k: they are hotkeys', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  const result = await $.ui.focus({ component: 'AbovePrompt', requestId: 'band', element: 'block-next', origin: { kind: 'person' } })
  expect(JSON.stringify(result)).toContain('deny')
  expect(focusMoves).toEqual([])
})

test('a new reply starts fresh Clients: nothing a block kept carries over', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  const ui = await fullscreen($, F)
  const first = await block(ui, LEAD)
  await $.turn.start({ text: 'again', turnId: 'turn-2' })
  await $.turn.complete({ turnId: 'turn-2', answer: 'A new reply.', durationMs: 1, isAborted: false, reason: 'answer' })
  expect(first).toMatch(/^block-\d+-0$/)
})

test('/synaptik in fullscreen says how to start: there is no navigator to open', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  const before = opened.length
  const answer = await synaptik($, '')
  expect(JSON.stringify(answer)).toContain('to review the reply')
  expect(opened.length).toBe(before)
})

test('Outside a review the reply is plain', async ($, on) => {
  await start($, on, F)
  const ui = await fullscreen($, F)
  expect(await ui.findAll({ type: 'Client' })).toEqual([])
  expect(await ui.find({ type: 'Text', text: ENGINE_DRAWING })).toBeDefined()
})

test('the band\'s focus leaving its controls ends the review', async ($, on) => {
  const clock = mock.clock(on)
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  expect((await (await fullscreen($, F)).findAll({ type: 'Client' })).length).toBeGreaterThan(0)
  await review($, null) // the ring leaves Synaptik's controls
  await clock.advance(400)
  expect(await (await fullscreen($, F)).findAll({ type: 'Client' })).toEqual([])
})

test('q from the band draws none of its controls for a moment, so the ring lets go of the band', async ($, on) => {
  const clock = mock.clock(on)
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  const b = await band($)
  await b.press({ key: await bandKey(b, 'review-end') })
  // Claude Code keeps a ring in its place, whatever the keys (#203): with no
  // control of Synaptik's drawn, it has nothing to stay on.
  expect(await (await band($)).findAll({ type: 'Button' })).toEqual([])
  await clock.advance(400)
  // Back for the next ctrl+x tab, without hotkeys outside a review.
  const after = await band($)
  expect(await bandKey(after, 'verb-accept')).toMatch(/^verb-accept@/)
  expect((await after.find({ type: 'Button', key: await bandKey(after, 'review-end') }))?.props.hotkey).toBeUndefined()
})

test('q after a click keeps the band\'s controls: its ring never had the keyboard', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  await clickAndPress(await fullscreen($, F), CACHE, ['q'])
  expect((await (await band($)).findAll({ type: 'Button' })).length).toBeGreaterThan(0)
})

test('the band losing the keyboard to a click in the reply keeps the review', async ($, on) => {
  const clock = mock.clock(on)
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  const ui = await fullscreen($, F)
  await review($, null)
  await clickAndPress(ui, CACHE, ['a'])
  await clock.advance(400)
  expect((await (await fullscreen($, F)).findAll({ type: 'Client' })).length).toBeGreaterThan(0)
  expect(suggested()).toBe('✓ "1. Cache sessions in Redis"')
})

test('A click on the band\'s hint starts the review', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  const b = await band($)
  await b.pointer({ type: 'down', x: 2, y: 0, button: 'left', in: 'band-hint' })
  expect((await (await fullscreen($, F)).findAll({ type: 'Client' })).length).toBeGreaterThan(0)
  // Review starts on the last block; ↑ ↑ moves up two, x rejects it.
  await b.key({ key: 'up', in: 'band-hint' })
  await b.key({ key: 'up', in: 'band-hint' })
  await b.key({ key: 'x', in: 'band-hint' })
  expect(suggested()).toMatch(/✗ "/)
  expect((await hintLines(await band($)))[0]).toMatch(/↑↓ blocks/)
})

// A background agent's completion: Claude answers it in a turn of the main
// loop, with no prompt of the person's (#213).
async function completion($: Parameters<typeof start>[0], rows: Awaited<ReturnType<typeof start>>, text: string) {
  await $.turn.start({ text: '<agent-message from="a1">[Subagent hand-back] done</agent-message>', turnId: 'turn-bg' })
  rows.push({ role: 'assistant', text, toolUses: [] }, { role: 'user', text: '<task-notification>\n<task-id>a1</task-id>', toolUses: [] })
  await $.turn.complete({ turnId: 'turn-bg', answer: text, durationMs: 1, isAborted: false, reason: 'answer' })
}

test('a turn starting ends the review, and the marks stay for the next one (#213)', async ($, on) => {
  const rows = await start($, on, F)
  await fullscreen($, F)
  await review($)
  const b = await band($)
  await b.press({ key: await bandKey(b, 'verb-accept') })
  await completion($, rows, 'Agent 1 is done.')
  // The keyboard went with the review's drawing while the turn ran: no review now.
  expect(await (await fullscreen($, F)).findAll({ type: 'Client' })).toEqual([])
  expect(await hintLines(await band($))).toEqual(['ctrl+x tab to continue reviewing', 'click here to continue reviewing'])
  // Back in, the mark is where it was.
  await review($)
  expect((await (await fullscreen($, F)).findAll({ type: 'Client' })).length).toBeGreaterThan(0)
  expect(suggested()).toMatch(/^✓ /)
})

test('a comment open in the reply when a turn starts is kept as a draft: not staged, and c reopens it (#213)', async ($, on) => {
  const rows = await start($, on, F)
  await fullscreen($, F)
  await review($)
  const ui = await fullscreen($, F)
  await clickAndPress(ui, CACHE, ['c', 'k', 'e', 'e', 'p'])
  const before = suggestions.length
  await $.turn.start({ text: '<agent-message from="a1">[Subagent hand-back] done</agent-message>', turnId: 'turn-bg' })
  // Proposed now, it would be forgotten as the turn starts, and outlive the review.
  expect(suggestions.length).toBe(before)
  rows.push({ role: 'assistant', text: 'Agent 1 is done.', toolUses: [] }, { role: 'user', text: '<task-notification>\n<task-id>a1</task-id>', toolUses: [] })
  await $.turn.complete({ turnId: 'turn-bg', answer: 'Agent 1 is done.', durationMs: 1, isAborted: false, reason: 'answer' })
  // Never ⏎'d: not staged, so nothing in the suggestion.
  expect(suggested()).not.toMatch(/keep/)
  // Back in, c on the block reopens it with the text, and ⏎ stages it.
  await review($)
  await clickAndPress(await fullscreen($, F), CACHE, ['c', 'return'])
  expect(suggested()).toBe('✎ "1. Cache sessions in Redis" → keep')
})

test('in an agent’s view the band steps aside, and a review running ends', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  // A subagent's transcript opened from the tasks list: the reply isn't on screen.
  const inAgent = await band($, { agentId: 'agent-1' })
  const texts = (await inAgent.findAll({ type: 'Text' })).map((t: FoundElement) => String(t.text))
  expect(texts).toEqual([ENGINE_DRAWING])
  expect(await inAgent.findAll({ type: 'Client' })).toEqual([])
  await inAgent.unmount()
  // Back in the main view: no review is running, and the band offers to start one.
  expect(await (await fullscreen($, F)).findAll({ type: 'Client' })).toEqual([])
  expect(await hintLines(await band($))).toEqual(['ctrl+x tab to review the reply', 'click here to review the reply'])
})

test('q ends the review', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  const ui = await fullscreen($, F)
  // In the reply, after a click: a comment keeps its q; outside one, q ends it.
  await clickAndPress(ui, CACHE, ['c', 'q', 'return', 'q'])
  expect(suggested()).toBe('✎ "1. Cache sessions in Redis" → q')
  expect(await (await fullscreen($, F)).findAll({ type: 'Client' })).toEqual([])
  // From the band (ctrl+x tab).
  await review($)
  expect((await (await fullscreen($, F)).findAll({ type: 'Client' })).length).toBeGreaterThan(0)
  const withEnd = await band($)
  await withEnd.press({ key: await bandKey(withEnd, 'review-end') })
  expect(await (await fullscreen($, F)).findAll({ type: 'Client' })).toEqual([])
  // From the band's hint, clicked.
  const b = await band($)
  const hint = await bandKey(b, 'band-hint', 'Client')
  await b.pointer({ type: 'down', x: 2, y: 0, button: 'left', in: hint })
  await b.key({ key: 'q', in: hint })
  expect(await (await fullscreen($, F)).findAll({ type: 'Client' })).toEqual([])
  expect(await hintLines(await band($))).toEqual(['ctrl+x tab to continue reviewing', 'click here to continue reviewing'])
})

test('the staged line says nothing about the prompt during a review: ⏎ applies an action there', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  await clickAndPress(await fullscreen($, F), CACHE, ['a'])
  promptBox.text = suggested() // taken before, still in the box
  expect((await (await band($)).find({ type: 'Text', text: /✓1/ }))?.text).toBe('⎿  ✓1')
  await typeInPrompt($, '!') // the review ends: now the box's state shows
  expect(await (await band($)).find({ type: 'Text', text: /⏎ sends what you typed/ })).toBeDefined()
})

test('ending a review draws the band\'s controls anew, so the keyboard goes back to the prompt', async ($, on) => {
  const clock = mock.clock(on)
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  const before = await band($)
  const end = await bandKey(before, 'review-end')
  const hint = await bandKey(before, 'band-hint', 'Client')
  await before.press({ key: end })
  await clock.advance(400)
  const after = await band($)
  // The controls that held the keyboard are gone: their keys are new.
  expect(await bandKey(after, 'review-end')).not.toBe(end)
  expect(await bandKey(after, 'band-hint', 'Client')).not.toBe(hint)
  expect(await after.find({ type: 'Button', key: end })).toBeUndefined()
})

test('a change in the prompt box redraws the band, so its note follows the box', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  await clickAndPress(await fullscreen($, F), CACHE, ['a', 'q'])
  expect((await (await band($)).find({ type: 'Text', text: /✓1/ }))?.text).toBe('⎿  ✓1 · tab, then ⏎ to send')
  promptBox.text = ''
  await typeInPrompt($, suggested())
  expect((await (await band($)).find({ type: 'Text', text: /✓1/ }))?.text).toBe('⎿  ✓1 · ⏎ sends your feedback')
  await typeInPrompt($, '!')
  expect((await (await band($)).find({ type: 'Text', text: /✓1/ }))?.text).toBe('⎿  ✓1 · ⏎ sends what you typed')
})

test('from the band\'s hint, a comment is typed in place like a clicked block\'s', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  const b = await band($)
  const hint = await bandKey(b, 'band-hint', 'Client')
  await b.pointer({ type: 'down', x: 2, y: 0, button: 'left', in: hint })
  // To "key each entry by user", → → to ✎ comment, ⏎ opens it; typed, a new line, staged.
  for (const key of ['home', 'down', 'down', 'right', 'right', 'return', 'n', 'o', 'space', 't', 't', 'l', '\\', 'return', 'k', 'return']) {
    await b.key({ key, in: hint })
  }
  const lead = '    ✎ "key each entry by user" → '
  expect(suggested()).toBe(['"1. Cache sessions in Redis"', `${lead}no ttl`, `${' '.repeat(lead.length)}k`].join('\n'))
  // While it is typed, it shows in place under its block, with its cursor.
  await b.key({ key: 'c', in: hint })
  const reply = await fullscreen($, F)
  const into = (await reply.findAll({ type: 'Client' })).find((c: FoundElement) => (c.props.props as { index: number }).index === KEY_BY_USER)
  expect((into?.props.props as { review: { editing?: { text: string } } }).review.editing?.text).toBe('no ttl\nk')
})

test('a click on an action applies it and keeps the keyboard in the reply', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  const ui = await fullscreen($, F)
  const into = await clickAndPress(ui, CACHE)
  // The block's region: its one row of text, then the menu.
  await ui.resize({ columns: 100, rows: 2, in: into })
  // "└ " at 2 cells in, then "[ ✓ accept ]" (12 cells): 17 is inside "[ ✗ reject ]".
  await ui.pointer({ type: 'down', x: 17, y: 1, button: 'left', in: into })
  expect(suggested()).toBe('✗ "1. Cache sessions in Redis"')
  // The menu is the block's own text — no Buttons: a Button would take the
  // keyboard when clicked.
  expect(await ui.find({ type: 'Text', text: /✗ reject/, in: into })).toBeDefined()
  expect(await ui.findAll({ type: 'Button', in: into })).toEqual([])
  // The same block still has the keyboard: ↓ moves, a accepts.
  await ui.key({ key: 'down', in: into })
  await ui.key({ key: 'a', in: into })
  expect(suggested()).toBe(['✗ "1. Cache sessions in Redis"', '    ✓ "key each entry by user"'].join('\n'))
})

test('on a narrow terminal the menu is its glyphs alone, one row, and a click still maps to its item', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  const ui = await fullscreen($, F)
  const into = await clickAndPress(ui, CACHE)
  // The full menu is 2 + 51 cells after the margin: 50 columns can't hold it.
  await ui.resize({ columns: 50, rows: 2, in: into })
  expect(await ui.find({ type: 'Text', text: /accept/, in: into })).toBeUndefined()
  expect((await ui.findAll({ type: 'Text', in: into })).map((t: FoundElement) => t.text).filter((t: unknown) => /^\[/.test(String(t)))).toEqual([
    '[ ✓ ]',
    '[ ✗ ]',
    '[ ✎ ]',
    '[ ❝ ]',
  ])
  // "└ " at 2 cells in, then "[ ✓ ]" (5 cells): 10 is inside "[ ✗ ]".
  await ui.pointer({ type: 'down', x: 10, y: 1, button: 'left', in: into })
  expect(suggested()).toBe('✗ "1. Cache sessions in Redis"')
})

test('the menu item under the mouse is drawn inverse, as a button under the mouse is', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  const ui = await fullscreen($, F)
  const into = await clickAndPress(ui, CACHE)
  await ui.resize({ columns: 100, rows: 2, in: into })
  const reject = async () => (await ui.findAll({ type: 'Text', in: into })).find((t: FoundElement) => String(t.text).includes('✗ reject'))
  await ui.pointer({ type: 'move', x: 17, y: 1, in: into })
  expect((await reject())?.props.inverse).toBe(true)
  await ui.pointer({ type: 'leave', x: 17, y: 1, in: into })
  expect((await reject())?.props.inverse).toBeUndefined()
  // Hovering marks nothing; the click does.
  expect(suggested()).toBe('')
  await ui.pointer({ type: 'down', x: 17, y: 1, button: 'left', in: into })
  expect(suggested()).toBe('✗ "1. Cache sessions in Redis"')
})

test('a staged comment of several lines shows as one row, so a click on the menu lands on the menu', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  const ui = await fullscreen($, F)
  const into = await clickAndPress(ui, CACHE, ['c', 'a', '\\', 'return', 'b', '\\', 'return', 'c', 'return'])
  expect(await ui.find({ type: 'Text', text: /→ a \(\+2 lines\)/, in: into })).toBeDefined()
  // The block's region: its text, the menu, then the comment's one row.
  await ui.resize({ columns: 100, rows: 3, in: into })
  await ui.pointer({ type: 'down', x: 17, y: 1, button: 'left', in: into })
  expect(suggested()).toBe('✗ "1. Cache sessions in Redis"')
})

test('a comment typed in place names its keys after the text, as the fields do', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  const ui = await fullscreen($, F)
  const into = await clickAndPress(ui, CACHE, ['c', 'h', 'i'])
  expect(await ui.find({ type: 'Text', text: /⏎ ok · \\⏎ new line/, in: into })).toBeDefined()
})

test('Backspace on a block takes its mark off', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  const ui = await fullscreen($, F)
  await clickAndPress(ui, CACHE, ['a', { key: 'down' }, 'x', 'backspace'])
  expect(suggested()).toBe('✓ "1. Cache sessions in Redis"')
  expect(((await hintLines(await band($)))[0])).toContain('⌫ unmark · q done')
})

test('Backspace on a commented block keeps the text for c, and on an unmarked block does nothing', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  const ui = await fullscreen($, F)
  await clickAndPress(ui, CACHE, ['a'])
  const into = await clickAndPress(ui, RATE_LIMIT, ['c', 'h', 'i', 'return', 'backspace'])
  expect(suggested()).toBe('✓ "1. Cache sessions in Redis"')
  await ui.key({ key: 'backspace', in: into })
  expect(suggested()).toBe('✓ "1. Cache sessions in Redis"')
  await ui.key({ key: 'c', in: into })
  await ui.key({ key: 'return', in: into })
  expect(suggested()).toContain('✎ "2. Rate-limit the login endpoint" → hi')
})

// Backspace itself is taken by a ui.key hook, which the test kit can't raise
// (2.1.340): the testbench checks it (#268).
test('from the band the legend names Backspace: ⌫ unmark (#268)', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  expect((await hintLines(await band($)))[0]).toContain('⏎ apply · ⌫ unmark · q done')
})

test('ctrl+u empties the comment being typed', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  const ui = await fullscreen($, F)
  const into = await clickAndPress(ui, CACHE, ['c', 'h', 'i', { key: 'u', ctrl: true }, 'o', 'k', 'return'])
  expect(suggested()).toBe('✎ "1. Cache sessions in Redis" → ok')
  await ui.key({ key: 'c', in: into })
  await ui.key({ key: 'u', ctrl: true, in: into })
  await ui.key({ key: 'return', in: into })
  expect(suggested()).not.toContain('✎')
})

// --- Stepping into a code block (fixtures/code.md) --------------------------

const C = 'code'
// The code fixture's blocks: the intro, the ts block, the paragraph.
const TS = 1
const PARAGRAPH = 2

// Whether a block draws this text: what its module last drew, as plain JSON.
async function draws(ui: Mounted, index: number, text: RegExp): Promise<boolean> {
  return text.test(JSON.stringify(await ui.drawn({ in: await block(ui, index) })))
}

test("A code block's menu has a 5th action", async ($, on) => {
  await start($, on, C)
  await fullscreen($, C)
  await review($)
  const ui = await fullscreen($, C)
  await clickAndPress(ui, TS, [])
  expect(await draws(ui, TS, /step in/)).toBe(true)
  await clickAndPress(ui, PARAGRAPH, [])
  expect(await draws(ui, PARAGRAPH, /step in/)).toBe(false)
})

test('s or step in enters the block', async ($, on) => {
  await start($, on, C)
  await fullscreen($, C)
  await review($)
  const ui = await fullscreen($, C)
  await clickAndPress(ui, TS, ['s'])
  expect(await draws(ui, TS, /step out/)).toBe(true)
  expect((await hintLines(await band($)))[0]).toMatch(/^Line 1 of \d+ · ↑↓ lines .* q step out$/)
  await clickAndPress(ui, TS, [])
  await ui.key({ key: 'q', in: await block(ui, TS) })
  expect(await draws(ui, TS, /step in/)).toBe(true)
  // Still in the review: q went up one level only.
  expect((await hintLines(await band($)))[0]).toMatch(/^Block \d+ of \d+/)
})

test('stepped in, the menu turns to glyphs where its items stop fitting, and a click on step out still lands', async ($, on) => {
  await start($, on, C)
  await fullscreen($, C)
  await review($)
  const ui = await fullscreen($, C)
  const into = await clickAndPress(ui, TS, ['s'])
  // Stepped in, the menu starts where the whole block's does: after the margin
  // and "└ ", 4 cells in. Its items are 64 cells: 68 columns hold them, 67 don't.
  await ui.resize({ columns: 68, rows: 20, in: into })
  expect(await draws(ui, TS, /↰ step out/)).toBe(true)
  await ui.resize({ columns: 67, rows: 20, in: into })
  expect(await draws(ui, TS, /↰ step out/)).toBe(false)
  expect(await ui.find({ type: 'Text', text: /^\[ ↰ \]$/, in: into })).toBeDefined()
  // Line 1 is one row, the menu the row under it: 4 + 5 × 4 = 24 is "[ ↰ ]".
  await ui.pointer({ type: 'down', x: 26, y: 1, button: 'left', in: into })
  expect((await hintLines(await band($)))[0]).toMatch(/^Block \d+ of \d+/)
  // Stepped out, the items are 63 cells (step in, not step out): they fit again.
  expect(await draws(ui, TS, /↳ step in/)).toBe(true)
})

test('After ctrl+x tab: s steps in', async ($, on) => {
  await start($, on, C)
  await fullscreen($, C)
  await review($)
  const ui = await fullscreen($, C)
  const b = await band($)
  // A review starts on the last block: walk up to the ts block.
  const at = Number((await hintLines(b))[0]?.match(/^Block (\d+)/)?.[1])
  for (let n = at - 1; n > TS; n--) await b.press({ key: await bandKey(b, 'block-previous') })
  await b.press({ key: await bandKey(b, 'code-step') })
  await b.press({ key: await bandKey(b, 'block-next') })
  await b.press({ key: await bandKey(b, 'verb-accept') })
  expect(suggested()).toContain('✓ line 2:')
  await b.press({ key: await bandKey(b, 'review-end') })
  expect(await draws(ui, TS, /step in/)).toBe(true)
})

test('a / x / c on a line stage it', async ($, on) => {
  await start($, on, C)
  await fullscreen($, C)
  await review($)
  const ui = await fullscreen($, C)
  await clickAndPress(ui, TS, ['s', 'down', 'x'])
  expect(suggested()).toContain('✗ line 2: "step onto this line, and the next."')
  await clickAndPress(ui, TS, ['backspace'])
  expect(suggested()).not.toContain('line 2')
})

test("stepped in, a marked line's glyph is on its own row, though the block has no glyph", async ($, on) => {
  await start($, on, C)
  await fullscreen($, C)
  await review($)
  const ui = await fullscreen($, C)
  await clickAndPress(ui, TS, ['s', 'down', 'x'])
  // The margin comes first in the block's drawing, one Text per row: an empty
  // first row would take no height, and line 2's ✗ would sit on line 1 (#168).
  const drawn = await fullscreen($, C)
  const rows = (await drawn.findAll({ type: 'Text', in: await block(drawn, TS) })).map((t: FoundElement) => t.text)
  expect(rows.slice(0, 2)).toEqual([' ', '✗'])
})

test('c opens a comment under the line', async ($, on) => {
  await start($, on, C)
  await fullscreen($, C)
  await review($)
  const ui = await fullscreen($, C)
  await clickAndPress(ui, TS, ['s', 'c', 'h', 'i', 'return'])
  expect(suggested()).toContain('✎ line 1: "/* A multi-line comment:" → hi')
  // Drawn again, as the hooks' redraw does: the tray reaches a block as props.
  const staged = await fullscreen($, C)
  expect(await draws(staged, TS, /→ hi/)).toBe(true)
  await staged.key({ key: 'c', in: await block(staged, TS) })
  expect(await draws(staged, TS, /"hi"/)).toBe(true)
})

test("A block's own mark and its lines' marks", async ($, on) => {
  await start($, on, C)
  await fullscreen($, C)
  await review($)
  const ui = await fullscreen($, C)
  await clickAndPress(ui, TS, ['a', 's', 'x'])
  expect(suggested()).toMatch(/^✓ "\/\* A multi-line comment:.*\n    ✗ line 1: /)
})

test(check('tables', 'the band says "Row 1 of 3'), async ($, on) => {
  await start($, on, 'tables')
  await fullscreen($, 'tables')
  await review($)
  const ui = await fullscreen($, 'tables')
  const clients = await ui.findAll({ type: 'Client' })
  const table = clients.map((c: FoundElement) => c.props.props as { index: number; text: string }).find((p: { text: string }) => p.text?.startsWith('| Option'))!.index
  await clickAndPress(ui, table, ['s', 'down'])
  expect((await hintLines(await band($)))[0]).toMatch(/^Row 2 of 3 · ↑↓ rows/)
  await clickAndPress(ui, table, ['x'])
  expect(suggested()).toContain('✗ row 2: "Memcached · low · $"')
})

