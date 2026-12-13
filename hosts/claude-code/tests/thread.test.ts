// Threads (SPEC §8, D52): discuss starts a block's own fork agent, talked to in its
// view; after each of its turns the summary and verdict are asked after its own
// conversation, and its reports are consumed.

import { expect, test } from 'claude-code/testing'
import type { FoundElement } from 'claude-code/testing'

import { AGENT_ID, agentReply, agents, band, goneAgents, completeAnswer, completes, ENGINE_DRAWING, fullscreen, spawned, spawnHold, start, suggested, synaptik, turn, userRow, views, viewDeny } from './engine'

const F = 'review'
const CACHE = 1

type Dollar = Parameters<typeof start>[0]
type Mounted = Awaited<ReturnType<typeof fullscreen>>

// A click on block `index`, then keys, in that block's Client.
async function clickAndPress(ui: Mounted, index: number, keys: string[]) {
  const clients = await ui.findAll({ type: 'Client' })
  const into = String(clients.find((c: FoundElement) => (c.props.props as { index: number }).index === index)!.key)
  await ui.pointer({ type: 'down', x: 4, y: 0, button: 'left', in: into })
  for (const key of keys) await ui.key({ key, in: into })
}

// As the fullscreen tests start a review: the band's ring on the first action.
const review = ($: Dollar) =>
  $.ui.focus({ component: 'AbovePrompt', requestId: 'band', element: 'verb-accept', origin: { kind: 'person' } })

// Discuss on the Redis block, from the reply: a press that isn't the person's own.
async function discussFromReply($: Dollar, on: Parameters<typeof start>[1]) {
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  // In the kit a press from the reply is the person's: Claude Code refuses it.
  viewDeny.reason = 'not person-initiated'
  await clickAndPress(await fullscreen($, F), CACHE, ['d'])
  viewDeny.reason = undefined
}

// A button on the band, found by how its key starts (keys carry a generation).
async function pressOnBand($: Dollar, keyStart: string, view: { agentId?: string } = {}) {
  const ui = await band($, view)
  try {
    const buttons = await ui.findAll({ type: 'Button' })
    const button = buttons.find((b: FoundElement) => String(b.key).startsWith(keyStart))
    if (!button) throw new Error(`no band button ${keyStart}`)
    await ui.press({ key: String(button.key) })
  } finally {
    await ui.unmount()
  }
}

async function bandHas($: Dollar, text: string | RegExp, view: { agentId?: string } = {}) {
  const ui = await band($, view)
  try {
    return Boolean((await ui.find({ type: 'Button', text })) ?? (await ui.find({ type: 'Text', text })))
  } finally {
    await ui.unmount()
  }
}

// The person writes in the agent's view, and the agent answers.
const typed = ($: Dollar, text: string) =>
  $.session.append({ agentId: AGENT_ID, message: { role: 'user', content: [{ type: 'text', text }] }, origin: { kind: 'composer' } })
const agentTurn = ($: Dollar, answer: string) =>
  $.turn.complete({ agentId: AGENT_ID, turnId: 'agent-turn', answer, durationMs: 1, isAborted: false, reason: 'answer' })
// A moment for the summary request, which runs apart from the hook, to land.
const tick = () => new Promise<void>(resolve => (globalThis as unknown as { setTimeout: (f: () => void, ms: number) => void }).setTimeout(resolve, 50))

// The agent says it's ready; the person asks; it answers; its summary lands.
async function talk($: Dollar, question = 'why Redis?', answer = 'Because it persists.') {
  await agentTurn($, 'Ready to discuss this block.')
  await typed($, question)
  await agentTurn($, answer)
  await tick()
}

test("discuss from the reply starts the block's own fork agent, and the band offers its thread", async ($, on) => {
  await discussFromReply($, on)
  expect(spawned).toHaveLength(1)
  expect(spawned[0]!.subagentType).toBe('fork')
  expect(spawned[0]!.description).toMatch(/^❝ block 2 · /)
  expect(spawned[0]!.prompt).toContain('Cache sessions in Redis')
  expect(spawned[0]!.prompt).not.toContain('<summary>')
  expect(await bandHas($, '▸ back to discussion')).toBe(true)
})

test("the band's offer, pressed, opens the agent's view", async ($, on) => {
  await discussFromReply($, on)
  await pressOnBand($, 'open-thread')
  expect(views.at(-1)).toEqual({ agentId: AGENT_ID })
})

test("the selected block's thread is offered on the band without a discuss; another block's is not", async ($, on) => {
  await discussFromReply($, on)
  await pressOnBand($, 'open-thread')
  // Back in the review, the Redis block still selected: its thread is offered,
  // without taking the ring (the entry key starts the review).
  const ui = await band($)
  const offer = (await ui.findAll({ type: 'Button' })).find((b: FoundElement) => String(b.key) === 'open-thread')
  expect(offer?.props.label).toBe('▸ back to discussion')
  expect(offer?.props.autoFocus).toBeUndefined()
  await ui.unmount()
  // Another block selected: nothing to offer.
  await review($)
  await clickAndPress(await fullscreen($, F), CACHE + 1, [])
  expect(await bandHas($, '▸ back to discussion')).toBe(false)
})

test("discuss pressed on the band opens the agent's view at once", async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  await pressOnBand($, 'verb-discuss')
  expect(spawned).toHaveLength(1)
  expect(views.at(-1)).toEqual({ agentId: AGENT_ID })
})

test('discussing a block again opens its agent; it never starts a second', async ($, on) => {
  await discussFromReply($, on)
  await review($)
  await pressOnBand($, 'verb-discuss')
  expect(spawned).toHaveLength(1)
  expect(views.at(-1)).toEqual({ agentId: AGENT_ID })
})

test('an agent Claude Code dropped is replaced, its prompt carrying the thread so far', async ($, on) => {
  await discussFromReply($, on)
  await talk($)
  // Ended, the agent leaves the list but its view still opens: no new one.
  agents.length = 0
  await review($)
  await pressOnBand($, 'verb-discuss')
  expect(spawned).toHaveLength(1)
  expect(views.at(-1)).toEqual({ agentId: AGENT_ID })
  // Dropped, its view is refused: a new agent takes its place, and opens.
  goneAgents.add(AGENT_ID)
  await review($)
  await pressOnBand($, 'verb-discuss')
  expect(spawned).toHaveLength(2)
  expect(views.at(-1)).toEqual({ agentId: 'agent-2' })
  expect(spawned[1]!.prompt).toContain('The thread so far, with an earlier agent that is gone')
  expect(spawned[1]!.prompt).toContain('Person: why Redis?\n\nYou: Because it persists.')
})

test('from the reply a dead agent is offered as it is; the offer, pressed, replaces it', async ($, on) => {
  await discussFromReply($, on)
  await talk($)
  agents.length = 0
  goneAgents.add(AGENT_ID)
  await review($)
  viewDeny.reason = 'not person-initiated'
  await clickAndPress(await fullscreen($, F), CACHE, ['d'])
  viewDeny.reason = undefined
  expect(spawned).toHaveLength(1)
  await pressOnBand($, 'open-thread')
  expect(spawned).toHaveLength(2)
  expect(views.at(-1)).toEqual({ agentId: 'agent-2' })
  expect(spawned[1]!.prompt).toContain('Person: why Redis?')
})

test("its ready line isn't the thread's; after the person's message and its answer, the summary is asked after its own conversation", async ($, on) => {
  await discussFromReply($, on)
  await agentTurn($, 'Ready to discuss this block.')
  await tick()
  expect(completes).toHaveLength(0)
  await typed($, 'why Redis?')
  await agentTurn($, 'Because it persists.')
  await tick()
  expect(completes).toHaveLength(1)
  expect(completes[0]!.from).toEqual({ agentId: AGENT_ID })
  expect(completes[0]!.prompt).toContain('<verdict>include</verdict> or <verdict>exclude</verdict>')
  // The verdict put it in the review, with its summary.
  expect(suggested()).toBe(['❝ "1. Cache sessions in Redis"', '    Actions: Add a 5-minute TTL.'].join('\n'))
})

test("its reports are consumed: the main conversation hears nothing of them", async ($, on) => {
  await discussFromReply($, on)
  const result = await $.agent.report({ agentId: AGENT_ID, status: 'completed', text: 'Because it persists.', subagentType: 'fork', provider: { plugin: 'synaptik', tier: 'user' } })
  expect(result).toEqual({ consumed: 'kept in its Synaptik thread' })
})

test('a report from a fork Synaptik spawned is consumed even when its thread is gone; anyone else\'s passes', async ($, on) => {
  await start($, on, F)
  const ours = await $.agent.report({ agentId: 'lost-1', status: 'failed', text: '', subagentType: 'fork', provider: { plugin: 'synaptik', tier: 'user' } })
  expect(ours).toEqual({ consumed: 'kept in its Synaptik thread' })
  const theirs = await $.agent.report({ agentId: 'other-1', status: 'completed', text: 'done', subagentType: 'fork', provider: { plugin: 'engine', tier: 'core' } })
  expect(theirs).toEqual({ text: 'done' })
})

test("in its view the band holds the way back and, once it has answered, the switch", async ($, on) => {
  await discussFromReply($, on)
  const view = { agentId: AGENT_ID }
  expect(await bandHas($, '◂ back', view)).toBe(true)
  expect(await bandHas($, /include in review/, view)).toBe(false)
  await talk($)
  expect(await bandHas($, '✓ include in review', view)).toBe(true)
  await pressOnBand($, 'thread-back', view)
  expect(views.at(-1)).toEqual({})
  // Switched off by the person: out of the review.
  await pressOnBand($, 'thread-include', view)
  expect(await bandHas($, '○ include in review', view)).toBe(true)
  expect(suggested()).not.toContain('❝')
})

test('the latest reply has the summary that goes under it, as a quote; older ones none', async ($, on) => {
  await discussFromReply($, on)
  await talk($)
  // The band under its view says which transcript is on screen.
  await (await band($, { agentId: AGENT_ID })).unmount()
  const latest = await agentReply($, 'Because it persists.')
  expect(await latest.find({ type: 'Text', text: /^│ Actions: Add a 5-minute TTL\.$/ })).toBeDefined()
  await latest.unmount()
  const older = await agentReply($, 'Ready to discuss this block.')
  expect(await older.find({ type: 'Text', text: /your review/ })).toBeUndefined()
  expect(await older.find({ type: 'Text', text: ENGINE_DRAWING })).toBeDefined()
})

test('its ready line has the block it discusses drawn above it; its other replies do not', async ($, on) => {
  await discussFromReply($, on)
  await agentTurn($, 'Ready to discuss this block.')
  await (await band($, { agentId: AGENT_ID })).unmount()
  const ready = await agentReply($, 'Ready to discuss this block.')
  expect(await ready.find({ type: 'Markdown', text: /^1\. Cache sessions in Redis/ })).toBeDefined()
  await ready.unmount()
  const other = await agentReply($, 'Something else.')
  expect(await other.find({ type: 'Markdown', text: /Cache sessions in Redis/ })).toBeUndefined()
  await other.unmount()
  // The prompt row is Claude Code's.
  const row = await userRow($, spawned[0]!.prompt)
  expect(await row.find({ type: 'Text', text: ENGINE_DRAWING })).toBeDefined()
})

test('a thread in the review shows ❝ in the margin; Backspace takes it out and keeps it', async ($, on) => {
  await discussFromReply($, on)
  await talk($)
  await review($)
  const ui = await fullscreen($, F)
  const cache = (await ui.findAll({ type: 'Client' })).find((c: FoundElement) => (c.props.props as { index: number }).index === CACHE)!
  expect((cache.props.props as { glyph?: string }).glyph).toBe('❝')
  await clickAndPress(ui, CACHE, ['backspace'])
  expect(suggested()).not.toContain('❝')
  expect(await bandHas($, '○ include in review', { agentId: AGENT_ID })).toBe(true)
})

test('#238: on a marked block, a verdict to include the thread leaves it out', async ($, on) => {
  await start($, on, F)
  await fullscreen($, F)
  await review($)
  viewDeny.reason = 'not person-initiated'
  await clickAndPress(await fullscreen($, F), CACHE, ['a', 'd'])
  await talk($)
  expect(suggested()).toBe('✓ "1. Cache sessions in Redis"')
  expect(await bandHas($, '○ include in review', { agentId: AGENT_ID })).toBe(true)
})

test('switching on a thread with no summary asks one at once, which sends something', async ($, on) => {
  await discussFromReply($, on)
  completeAnswer.text = '<summary></summary>\n<verdict>exclude</verdict>'
  await talk($)
  expect(suggested()).not.toContain('❝')
  completeAnswer.text = '<summary>\nContext: I asked why Redis; no change.\n</summary>\n<verdict>include</verdict>'
  await pressOnBand($, 'thread-include', { agentId: AGENT_ID })
  await tick()
  expect(completes).toHaveLength(2)
  expect(completes[1]!.prompt).toContain('The person chose to include this discussion')
  expect(suggested()).toContain('Context: I asked why Redis; no change.')
})

test('/synaptik off asks no summary after a turn; on asks the ones missed', async ($, on) => {
  await discussFromReply($, on)
  await synaptik($, 'off')
  await talk($)
  expect(completes).toHaveLength(0)
  await synaptik($, 'on')
  await tick()
  expect(completes).toHaveLength(1)
})

test('a line of a code block gets its own thread, about that line', async ($, on) => {
  await start($, on, 'code')
  await fullscreen($, 'code')
  await review($)
  viewDeny.reason = 'not person-initiated'
  await clickAndPress(await fullscreen($, 'code'), 1, ['s', 'down', 'd'])
  expect(spawned).toHaveLength(1)
  expect(spawned[0]!.description).toMatch(/^❝ block 2 line 2 · /)
  expect(spawned[0]!.prompt).toContain('The thread is about line 2: "step onto this line, and the next."')
})

test('#194: a new reply keeps the thread, switched off; talked to again, it is sent first, led by where it came from', async ($, on) => {
  const rows = await start($, on, F)
  await fullscreen($, F)
  await review($)
  viewDeny.reason = 'not person-initiated'
  await clickAndPress(await fullscreen($, F), CACHE, ['d'])
  viewDeny.reason = undefined
  await talk($)
  expect(suggested()).toContain('Actions: Add a 5-minute TTL.')
  await turn($, rows, [
    { role: 'user', text: 'go on', toolUses: [] },
    { role: 'assistant', text: 'Done. Next, the rate limiter.', toolUses: [] },
  ])
  // In its view all is as before, switched off by the new reply.
  expect(await bandHas($, '○ include in review', { agentId: AGENT_ID })).toBe(true)
  const latest = await agentReply($, 'Because it persists.')
  expect(await latest.find({ type: 'Text', text: '○ not included in the review' })).toBeDefined()
  await latest.unmount()
  // The new reply's block 2 is another block: no offer of the old thread.
  expect(await bandHas($, /back to discussion/)).toBe(false)
  // Talked to again: the summary asks for a Context line, and the verdict switches it on.
  await typed($, 'and for admins?')
  await agentTurn($, '30 minutes for admins.')
  await tick()
  expect(completes.at(-1)!.prompt).toContain('one of your earlier replies')
  expect(suggested()).toMatch(/^❝ On your earlier reply \("1\. Cache sessions in Redis.*"\), block 2:\n {4}Actions: Add a 5-minute TTL\./)
  expect(spawned).toHaveLength(1)
})

test('#194: a thread whose agent starts while a new reply lands is kept on the earlier reply', async ($, on) => {
  const rows = await start($, on, F)
  await fullscreen($, F)
  await review($)
  let release = () => {}
  spawnHold.until = new Promise<void>(resolve => (release = resolve))
  viewDeny.reason = 'not person-initiated'
  const pressing = clickAndPress(await fullscreen($, F), CACHE, ['d'])
  // The new reply lands only once the spawn is held: earlier, it would redraw
  // the reply under the click and the d (a fixed wait was flaky on CI).
  for (let i = 0; i < 100 && spawned.length === 0; i++) await tick()
  expect(spawned.length).toBe(1)
  viewDeny.reason = undefined
  await turn($, rows, [
    { role: 'user', text: 'go on', toolUses: [] },
    { role: 'assistant', text: 'Done. Next, the rate limiter.', toolUses: [] },
  ])
  release()
  await pressing
  await tick()
  // Not offered on the new reply, whose block 2 is another block.
  expect(await bandHas($, /back to discussion/)).toBe(false)
  // Its agent is still Synaptik's: its view has the thread's band.
  expect(await bandHas($, '◂ back', { agentId: AGENT_ID })).toBe(true)
})
