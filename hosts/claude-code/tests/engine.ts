// The engine beneath Synaptik, for UI tests with Claude Code's test kit.
//
// In a test nothing sits beneath the plugin: the test's own `on` hooks stand for
// the engine and must answer every engine call the mod makes — events with
// their result, plain calls with { value }. The test's `$` has no state noun,
// so tests drive the mod as a session does and assert on what is drawn.

import type { On } from 'claude-code'

import { FIXTURES } from './fixtures.generated'

export const PLUGIN = 'synaptik'
export const PANE = 'synaptik-map'

// The test's `$`. Its calls are typed per event; these helpers pass plain
// objects shaped as the events expect, so they take it loosely.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Dollar = any

// A transcript row as `$.session.messages()` answers it.
export type Row = { role: 'user' | 'assistant'; text: string; toolUses: unknown[]; toolResults?: unknown[] }

// A fixture as the transcript a real run leaves: the prompt, then each piece
// of the reply, with a tool call and its result where a `<<STOP WRITING…>>` stood.
export function transcriptOf(name: string): Row[] {
  const fixture = FIXTURES[name]
  if (!fixture) throw new Error(`no fixture "${name}"`)
  const rows: Row[] = [{ role: 'user', text: `run ${name}`, toolUses: [] }]
  fixture.pieces.forEach((piece, i) => {
    if (i > 0) {
      rows.push({ role: 'assistant', text: '', toolUses: [{ tool: 'Bash', input: { command: 'sleep 1' } }] })
      rows.push({ role: 'user', text: '', toolUses: [], toolResults: [{ text: '' }] })
    }
    rows.push({ role: 'assistant', text: piece, toolUses: [] })
  })
  return rows
}

// The checklist line a test stands for, found by how it starts — so a test
// name is the fixture's own sentence, and a reworded fixture fails loudly.
export function check(name: string, startsWith: string): string {
  const line = FIXTURES[name]?.checks.find(c => c.startsWith(startsWith))
  if (!line) throw new Error(`fixture "${name}" has no check starting "${startsWith}"`)
  return `${name} › ${line}`
}

// Every suggestion Synaptik proposed in the prompt box, in order; the last one
// is what the box shows. Reset by `engine`.
export const suggestions: string[] = []

// The compiled prompt as last proposed.
export function suggested(): string {
  return suggestions[suggestions.length - 1] ?? ''
}

// What the prompt box holds, as `$.prompt.read()` answers it; a test sets it to
// stand for what the person typed or took. Reset by `engine`.
export const promptBox = { text: '' }

// Every move of the focus ring that Synaptik's ui.focus hook passed on to the
// engine, as it passed it, in order. Reset by `engine`.
export const focusMoves: { element?: string }[] = []

// Whether Claude Code places the navigator when it is opened; a test clears it
// to stand for a terminal too narrow (an unasked open waits undrawn). Reset by
// `engine`.
export const placement = { isPlaced: true }

// Every $.ui.close of the navigator. Reset by `engine`.
export const closed: string[] = []

// Every $.ui.open of the navigator, and whether it asked for the keyboard.
// Reset by `engine`.
export const opened: { focus: boolean }[] = []

// Every $.model.fork prompt, in order, and the answer each gets (the text, or
// a reason it has none). Reset by `engine`.
export const forks: string[] = []
// `text` undefined: no answer, for `reason`.
export const forkAnswer = { text: 'An answer.' as string | undefined, reason: 'empty-reply' }
// Set, a fork waits for it before it answers: an answer pending, to cancel.
export const forkHold = { until: undefined as Promise<void> | undefined }

// The session's id, as $.session.id answers it: a test changes it, as /resume
// and /clear do. Reset by `engine`.
export const session = { id: 'session-1' }

// Every slash command Synaptik registered. Reset by `engine`.
export const registered: string[] = []



// The `last` of every transcript read. Reset by `engine`.
export const reads: (number | undefined)[] = []

// Every prompt submitted by Synaptik — none: the person sends (D30). Reset by
// `engine`.
export const submitted: string[] = []

// A thread's agent (D52): every spawn's prompt and description, every message
// sent to an agent, and every row appended, as it passed.
// `agents` is what $.agent.list() answers, `agentRows` an agent's transcript.
// Reset by `engine`.
export const spawned: { prompt: string; description?: string; subagentType?: string }[] = []
export const sentToAgents: { to: unknown; text: string }[] = []
export const appended: unknown[] = []
export const agents: { id: string; description: string; status: string; taskStatus: string; hasRow: boolean; startTime: number }[] = []
// How the agent spawned stands when spawn returns: `completed` for one whose
// first turn ended first. Reset by `engine`.
// `deny`: Claude Code refusing the spawn, with its reason.
export const spawnedAgent = { taskStatus: 'running', deny: undefined as string | undefined }
// Set, a spawn answers only once it resolves: a reply can land meanwhile.
export const spawnHold = { until: undefined as Promise<void> | undefined }
export const agentRows: Row[] = []
export const AGENT_ID = 'agent-1'
// The label of every agent row, and the text of every reply row, Claude Code
// was asked to draw. Reset by `engine`.
export const agentLabels: string[] = []
export const drawnTexts: string[] = []
// Every $.ui.view asked, and the refusal it gets, if any: a press in the reply
// isn't the person's own (D52). Reset by `engine`.
export const views: { agentId?: string }[] = []
export const viewDeny = { reason: undefined as string | undefined }
// Agents Claude Code dropped: their view answers `no agent under that id`.
export const goneAgents = new Set<string>()
// Every $.model.complete asked after an agent's conversation (`from`), and its
// answer: undefined for none. Reset by `engine`.
export const completes: { from?: { agentId?: string }; prompt: string }[] = []
export const completeAnswer = { text: '<summary>\nActions: Add a 5-minute TTL.\n</summary>\n<verdict>include</verdict>' as string | undefined }

// Answers every engine call Synaptik makes, with `rows` as the transcript —
// read live, so a test can change it, as a turn does.
export function engine(on: On, rows: Row[]) {
  suggestions.length = 0
  focusMoves.length = 0
  submitted.length = 0
  promptBox.text = ''
  placement.isPlaced = true
  opened.length = 0
  registered.length = 0
  closed.length = 0
  forks.length = 0
  reads.length = 0
  session.id = 'session-1'
  forkAnswer.text = 'An answer.'
  forkAnswer.reason = 'empty-reply'
  forkHold.until = undefined
  spawned.length = 0
  sentToAgents.length = 0
  appended.length = 0
  agents.length = 0
  agentRows.length = 0
  spawnedAgent.taskStatus = 'running'
  spawnedAgent.deny = undefined
  spawnHold.until = undefined
  agentLabels.length = 0
  drawnTexts.length = 0
  views.length = 0
  viewDeny.reason = undefined
  goneAgents.clear()
  completes.length = 0
  completeAnswer.text = '<summary>\nActions: Add a 5-minute TTL.\n</summary>\n<verdict>include</verdict>'
  const event = (name: string, fn: (e: never) => unknown) =>
    on(name as never, ((_$: unknown, e: never) => fn(e)) as never)
  const call = (name: string, value: (e: never) => unknown) =>
    on(name as never, ((_$: unknown, e: never) => ({ value: value(e) })) as never)

  // The newest `last` rows, as Claude Code cuts them; all of them with none.
  call('session.messages', (e: { last?: number; agentId?: string }) => {
    if (e.agentId) return agentRows
    reads.push(e.last)
    return e.last ? rows.slice(-e.last) : rows
  })
  // Raised in the Agent tool's own spelling (`subagent_type`).
  event('agent.spawn', async (e: { prompt: string; description?: string; subagent_type?: string }) => {
    spawned.push({ prompt: e.prompt, description: e.description, subagentType: e.subagent_type })
    if (spawnHold.until) await spawnHold.until
    if (spawnedAgent.deny) return { deny: spawnedAgent.deny }
    // The kit keeps core's agentId from a hook's answer: the agent is found in
    // the list by its description, as when core gives none.
    // The first agent is AGENT_ID; a later one, replacing it, an id of its own.
    const id = spawned.length === 1 ? AGENT_ID : `agent-${spawned.length}`
    agents.push({ id, description: e.description ?? '', status: 'running', taskStatus: spawnedAgent.taskStatus, hasRow: true, startTime: 1 })
    return { model: 'claude-opus-5-5', agentId: id }
  })
  call('agent.list', () => agents)
  // Beneath Synaptik, a report goes to its parent as written.
  event('agent.report', (e: { text: string }) => ({ text: e.text }))
  call('ui.view', (e: { agentId?: string }) => {
    views.push({ ...(e.agentId ? { agentId: e.agentId } : {}) })
    // Who pressed is checked before the agent (2.1.340, #194).
    if (viewDeny.reason) return { deny: viewDeny.reason }
    if (e.agentId && goneAgents.has(e.agentId)) return { deny: 'no agent under that id' }
    return {}
  })
  on('model.complete' as never, (async (_$: unknown, e: { from?: { agentId?: string }; prompt: string }) => {
    completes.push({ ...(e.from ? { from: e.from } : {}), prompt: e.prompt })
    const usage = { input_tokens: 140, output_tokens: 60, cache_read_input_tokens: 47_000, cache_creation_input_tokens: 300 }
    const value = completeAnswer.text === undefined ? { isAnswered: false, reason: 'api-error', usage } : { isAnswered: true, text: completeAnswer.text, usage }
    return { value }
  }) as never)
  event('session.send', (e: { to: unknown; text: string }) => {
    sentToAgents.push({ to: e.to, text: e.text })
    return { isDelivered: true }
  })
  // The kit keeps the row beneath: this only notes what passed down to it.
  on('session.append' as never, ((_$: unknown, e: { message: unknown }, next: (e: unknown) => unknown) => {
    appended.push(e.message)
    return next(e)
  }) as never)
  call('session.id', () => session.id)
  event('session.end', (e: { sessionId: string }) => ({ sessionId: e.sessionId }))
  call('command.register', (e: { name: string }) => {
    registered.push(e.name)
    return { command: e.name }
  })
  call('ui.open', (e: { focus?: boolean }) => {
    opened.push({ focus: e.focus === true })
    return { isPlaced: placement.isPlaced }
  })
  // A hook of its own, not call(): held, it answers once the hold resolves.
  on('model.fork' as never, (async (_$: unknown, e: { prompt: string }) => {
    forks.push(e.prompt)
    const usage = { input_tokens: 16, output_tokens: 3, cache_read_input_tokens: 50_000, cache_creation_input_tokens: 0 }
    if (forkHold.until) await forkHold.until
    const value = forkAnswer.text === undefined ? { isAnswered: false, reason: forkAnswer.reason, usage } : { isAnswered: true, text: forkAnswer.text, usage }
    return { value }
  }) as never)
  call('ui.invalidate', () => undefined)
  call('ui.toast', () => undefined)
  event('ui.message', () => ({}))
  // A close answers nothing (void); since 2.1.304 a test hook must still say
  // so explicitly, as a plain call's empty value.
  event('ui.close', (e: { id?: string }) => {
    closed.push(e.id ?? '')
    return { value: undefined }
  })
  call('prompt.read', () => ({ text: promptBox.text, cursor: promptBox.text.length }))
  event('session.start', (e: { cwd: string }) => ({ cwd: e.cwd }))
  event('ui.scroll', () => ({}))
  // A move of the focus ring, raised by a test (`focus`): passed on by
  // Synaptik's ui.focus hook, recorded here. Synaptik's own $.ui.focus calls
  // cannot be answered by a test; it guards them, and logs where it sent focus
  // (`log`). Answered for every plugin, a move onto another mod's button too.
  on('ui.focus' as never, { plugin: '*' } as never, ((_$: unknown, e: { element?: string }) => {
    focusMoves.push({ element: e.element })
    return {}
  }) as never)
  event('prompt.submit', (e: { text: string }) => {
    submitted.push(e.text)
    return { text: e.text }
  })
  // An edit in the prompt box, as the editor makes it: the box holds the result.
  event('prompt.edit', (e: { text: string; start: number; end: number; inputText: string }) => {
    promptBox.text = e.text.slice(0, e.start) + e.inputText + e.text.slice(e.end)
    return { text: promptBox.text, cursor: e.start + e.inputText.length }
  })
  event('prompt.change', (e: { text: string }) => {
    promptBox.text = e.text
    return { text: e.text }
  })
  event('prompt.fill', (e: { text: string }) => {
    promptBox.text = e.text
    return { isFilled: true }
  })
  event('prompt.suggest', (e: { text: string }) => {
    suggestions.push(e.text)
    return { isShown: true }
  })
  event('turn.start', (e: { turnId: string }) => ({ turnId: e.turnId }))
  event('turn.complete', (e: { answer: string }) => ({ text: e.answer }))
  // Claude Code's own drawing, when a hook passes a component through: a
  // marker, so a test can tell "Synaptik drew it" from "passed it on".
  event('ui.render', (e: { component?: string; props?: { label?: string; text?: string } }) => {
    if (e.component === 'AgentRow') agentLabels.push(String(e.props?.label))
    if (e.component === 'AssistantMessage') drawnTexts.push(String(e.props?.text))
    return { type: 'Text', props: {}, children: [ENGINE_DRAWING] }
  })
}

// The text of Claude Code's own drawing in a test (see `engine`).
export const ENGINE_DRAWING = '<claude code drew this>'

// Loads a fixture as the session's transcript and starts the session, so
// Synaptik adopts its reply through its real code path. Returns the transcript,
// for a test to add a turn to.
export async function start($: Dollar, on: On, name: string, rows = transcriptOf(name)) {
  engine(on, rows)
  await $.session.start({ cwd: '/tmp/synaptik-test', surface: 'terminal', isInteractive: true })
  return rows
}

// A turn as Claude Code runs it: started, the new rows written, then complete.
export async function turn($: Dollar, rows: Row[], added: Row[], reason: 'answer' | 'aborted' = 'answer') {
  await $.turn.start({ text: String(added[0]?.text ?? ''), turnId: 'turn-test' })
  rows.push(...added)
  const answer = added.filter(r => r.role === 'assistant').map(r => r.text).join('\n\n')
  await $.turn.complete({
    turnId: 'turn-test',
    answer,
    durationMs: 1,
    isAborted: reason === 'aborted',
    reason,
  })
}

// The focus ring moving in the navigator: to `element` (a key), or to Claude
// Code's own stop on the pane when absent. By the person, or by the navigator's
// autoFocus as it takes the keyboard ('plugin').
export function focus($: Dollar, element: string | undefined, kind: 'person' | 'plugin' = 'person') {
  const origin = kind === 'person' ? { kind } : { kind, name: PLUGIN }
  return $.ui.focus({ component: 'Pane', requestId: PANE, element, origin })
}

// The band as Claude Code draws it above the prompt: under the main
// conversation's view, or an agent's (`{ agentId }`, opened from the tasks list).
export function band($: Dollar, view: { agentId?: string } = {}) {
  return $.ui.mount({
    plugin: PLUGIN,
    surface: 'terminal',
    component: 'AbovePrompt',
    props: { hasSurvey: false, isWorking: false, maxRows: 8, bodyColumns: 100, scroll: { offset: 0, bodyRows: 8 }, view },
  })
}

// Mounts the navigator: docked (fullscreen) or inline (classic).
export function pane($: Dollar, placement: 'dock' | 'inline', isFocused = true, rows = 20) {
  return $.ui.mount({
    plugin: PLUGIN,
    surface: 'terminal',
    component: 'Pane',
    requestId: PANE,
    props: {
      title: 'Synaptik',
      isFocused,
      bodyColumns: placement === 'dock' ? 30 : 120,
      placement,
      scroll: { offset: 1, bodyRows: rows },
      view: {},
    },
  })
}

// Mounts a user row of the transcript: in a thread agent's view, its first row
// is the prompt it was started with (D52).
export function userRow($: Dollar, text: string) {
  return $.ui.mount({
    plugin: PLUGIN,
    surface: 'terminal',
    component: 'UserMessage',
    props: { text, origin: { kind: 'composer' }, isExpanded: false },
    viewport: { columns: 120, rows: 40, isFullscreen: true },
  })
}

// Mounts an agent's reply row, as its view draws it.
export function agentReply($: Dollar, text: string) {
  return $.ui.mount({
    plugin: PLUGIN,
    surface: 'terminal',
    component: 'AssistantMessage',
    props: { text, isFirstOfReply: true },
    viewport: { columns: 120, rows: 40, isFullscreen: true },
  })
}

// Mounts one piece of a fixture's reply, as the transcript draws it.
export function reply($: Dollar, name: string, piece = 0) {
  return $.ui.mount({
    plugin: PLUGIN,
    surface: 'terminal',
    component: 'AssistantMessage',
    props: { text: FIXTURES[name]!.pieces[piece]!, isFirstOfReply: piece === 0 },
    viewport: { columns: 120, rows: 40 },
  })
}

// Mounts one piece of a fixture's reply as fullscreen draws it (D41): each
// block a Client the person clicks and types into.
export function fullscreen($: Dollar, name: string, piece = 0) {
  return $.ui.mount({
    plugin: PLUGIN,
    surface: 'terminal',
    component: 'AssistantMessage',
    props: { text: FIXTURES[name]!.pieces[piece]!, isFirstOfReply: piece === 0 },
    viewport: { columns: 120, rows: 40, isFullscreen: true },
  })
}

// The person types (or pastes, with no key) into the prompt box.
export function typeInPrompt($: Dollar, inputText: string, key: { key: string } | null = { key: inputText }) {
  const text = promptBox.text
  return $.prompt.edit({
    origin: { kind: 'person' },
    text,
    cursor: text.length,
    start: text.length,
    end: text.length,
    inputText,
    ...(key ? { key } : {}),
  })
}

// A person's ↑ (by = -1) or ↓ (by = 1) in the navigator.
export function arrow($: Dollar, by: 1 | -1) {
  return $.ui.scroll({
    component: 'Pane',
    requestId: PANE,
    offset: 1 + by,
    by,
    bodyRows: 20,
    contentRows: 22,
    origin: { kind: 'person' },
  })
}

// A person's Home (to the top) or End (to the bottom) in the navigator: Claude
// Code scrolls by the whole tree for them.
export function jump($: Dollar, to: 'home' | 'end') {
  const by = to === 'home' ? -22 : 22
  return $.ui.scroll({
    component: 'Pane',
    requestId: PANE,
    offset: to === 'home' ? 0 : 2,
    by,
    bodyRows: 20,
    contentRows: 22,
    origin: { kind: 'person' },
  })
}

// A person's wheel or trackpad over the navigator: a tick is `by` ±1, a fast
// spin more. Unlike a key, it carries the cell the pointer was over.
export function wheel($: Dollar, by: number) {
  return $.ui.scroll({
    component: 'Pane',
    requestId: PANE,
    offset: 1 + by,
    by,
    bodyRows: 20,
    contentRows: 22,
    origin: { kind: 'person' },
    pointer: { column: 2, row: 5 },
  })
}

// "Block N of M" as the navigator draws it.
export async function position(ui: Dollar) {
  const found = await ui.find({ type: 'Text', text: /Block \d+ of \d+/ })
  const m = found?.text.match(/Block (\d+) of (\d+)/)
  if (!m) throw new Error('no "Block N of M" drawn')
  return { at: Number(m[1]), of: Number(m[2]) }
}

// Walks the navigator up from where it is until the selected block — the one
// Markdown the classic (inline) navigator draws — matches; throws if none does.
export async function select($: Dollar, ui: Dollar, match: RegExp) {
  const { of } = await position(ui)
  for (let i = 0; i <= of; i += 1) {
    const selected = await ui.find({ type: 'Markdown' })
    if (match.test(String(selected?.props.text ?? selected?.text ?? ''))) return
    await arrow($, -1)
  }
  throw new Error(`no block matches ${match}`)
}

// Every block's text, first to last, by walking the classic navigator from the
// last block up. Leaves the selection on the first block.
export async function walk($: Dollar, ui: Dollar): Promise<string[]> {
  const { of } = await position(ui)
  const seen: string[] = []
  for (let i = 0; i < of; i += 1) {
    const selected = await ui.find({ type: 'Markdown' })
    seen.unshift(String(selected?.props.text ?? selected?.text ?? ''))
    await arrow($, -1)
  }
  return seen
}

// `/synaptik <args>`, as the person types it; `''` for a bare `/synaptik`.
export function synaptik($: Dollar, args: string) {
  return $.command.run({ command: 'synaptik', args })
}

// What Synaptik observed (`/synaptik log`): where it sent focus, among others.
export async function log($: Dollar): Promise<string> {
  const result = await $.command.run({ command: 'synaptik', args: 'log' })
  return String(result?.text ?? '')
}
