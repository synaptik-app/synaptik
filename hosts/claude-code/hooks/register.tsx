// Synaptik's hooks: the only file that touches `$` (CLAUDE.md). The logic is in
// src/; this draws it and wires it to Claude Code. What it draws (SPEC):
//   reply      the selected block on the selection background, its mark in
//              the margin, the actions under it (§6)
//   navigator  a pane: a map of the blocks docked in fullscreen, the selected
//              block itself in classic; ↑/↓ blocks, Tab or ←/→ actions (§10)
//   band       above the prompt: what is staged, and the keys (§7)
//   /synaptik  open the navigator; help, on/off, config, log (§10, D39)

import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Mark } from '../types'
import { lineKey, partCounts, partsOf, quote, segment } from '../src/blocks'
import { grows, lastTurn } from '../src/turn'
import { compile as compileTray, GLYPH, PARTLY, preview, THREAD_GLYPH } from '../src/compile'
import { clear as clearMark, clearBlock, draftComment, dropComment, EMPTY, finishComment as finishTrayComment, lineMarks, newlyMarked, toggle as toggleMark } from '../src/tray'
import type { Part, Tray } from '../src/tray'
import { apply as applyMenu, closed, letGo, paste, press, receive, START } from '../src/review'
import type { Action, Held, Key, Numbered, Review } from '../src/review'
import { blockCounter } from '../src/counter'
import { classicRows, clip, drawnRows, minimap } from '../src/layout'
import { glyphCounts } from '../src/tally'
import { decorate } from '../src/decorate'
import {
  agentLabel,
  anchorOf,
  clearedThreads,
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
} from '../src/threads'
import type { Anchor, Thread } from '../src/threads'
import { forPane, rowRecord } from '../src/pane'
import {
  BAND_COMMENT_PREFIX,
  BULLET,
  COMMENT_HINT,
  COMMENT_PREFIX,
  commentKey,
  MARGIN,
  MAX_DRAWN,
  baseKey,
  END_REVIEW,
  STEP_INTO,
  generational,
  NEXT_BLOCK,
  PANE,
  PANE_ANCHOR,
  PANE_COLUMNS,
  PREVIOUS_BLOCK,
  VERBS,
} from './ui'
import { ClassicView, EmptyView } from './views/navigator'
import type { NavigatorActions } from './views/navigator'
import { ReplyView } from './views/reply'
import { BandKeysView, BandView, ThreadBandView } from './views/band'

const isOn = atom({ plugin: 'synaptik', key: 'isOn' } as const, true)
const isWorking = atom({ plugin: 'synaptik', key: 'isWorking' } as const, false)
const lastText = atom({ plugin: 'synaptik', key: 'lastText' } as const, '')
const selected = atom({ plugin: 'synaptik', key: 'selected' } as const, 0)
const marks = atom({ plugin: 'synaptik', key: 'marks' } as const, {})
const comments = atom({ plugin: 'synaptik', key: 'comments' } as const, {})
const isCommenting = atom({ plugin: 'synaptik', key: 'isCommenting' } as const, false)
const focusedVerb = atom({ plugin: 'synaptik', key: 'focusedVerb' } as const, '')
const isPaneShown = atom({ plugin: 'synaptik', key: 'isPaneShown' } as const, false)
// What the comment field is drawn with when it opens. The field is never redrawn
// from the live comment: a redraw replaces what the person typed (InputProps).
const commentSeed = atom({ plugin: 'synaptik', key: 'commentSeed' } as const, '')
const commentSeq = atom({ plugin: 'synaptik', key: 'commentSeq' } as const, 0)
// Threads by block index (src/threads.ts), discarded with the tray.
const threads = atom({ plugin: 'synaptik', key: 'threads' } as const, {} as Record<string, Thread>)

// Synaptik draws only in the terminal renderer (D40): every render hook passes
// any other surface (the Desktop app, the mobile app, VS Code) to next(e).

// What happened, for `/synaptik log` and bug reports: events and failures —
// adopting, suggesting, scrolling and focus moves, comments —
// not every redraw or keystroke, which would push them out of its 60 lines.
// Module variable, not $.state: a render hook may not write state. Lost on reload.
const observed: string[] = []
function observe(line: string) {
  observed.push(line)
  observed.splice(0, Math.max(0, observed.length - 60))
}

// The transcript row of the reply being marked, for revealing it when a block
// key cannot be scrolled to. Set while drawing; lost on reload.
let replyRequestId = ''

// The turn-duration row Claude Code draws after a turn (`✻ Cogitated for 19s`),
// the newest one seen. Scrolling it to the window's bottom brings the end of the
// reply above it into view — the reply itself, taller than the window, can only
// be scrolled to its top. Lost on reload.
let turnRowId = ''
const turnRowsSeen = new Set<string>()

// Whether the navigator holds the keyboard. Esc raises no ui.focus event, so
// the only reliable source is the navigator's own drawing (Pane isFocused);
// a drawing may not write state, so it lands here and asks for a redraw.
let isNavigatorFocused = false

// The classic navigator (#31): the terminal's size, as last seen by a drawing;
// how far the selected block is scrolled inside it (PgUp/PgDn); and how many
// rows its text area had at the last draw.
let screen = { columns: 120, rows: 40 }
let blockOffset = 0
let blockTextRows = 1

// Whether the compiled prompt is the prompt box's dim suggestion right now
// (Tab takes it). Set from prompt.suggest's answer; the band words itself by it.
let isSuggested = false

// The shortened suggestion last proposed, if it differs from the full text:
// taking it brings the full text instead (prompt.change).
let shortProposed: string | undefined

// Fullscreen reviews in the reply itself (D41): each block a Client
// (client/block.tsx), no navigator pane. Learned from the first drawing's
// viewport, since a session starts before anything is drawn.
let isFullscreen = false
// The review the blocks share, and the last action applied (src/review.ts).
let held: Held = { review: START, acked: 0 }
// Who has the keyboard in fullscreen, as far as the hooks can tell: the reply (a
// block posted), the band (its ring moved onto Synaptik's controls), the band's
// hint (clicked, it takes the raw keys), or neither (the person typed in the
// prompt). Esc raises nothing, so it is never seen.
let holder: 'reply' | 'band' | 'hint' | undefined
// Each adopted reply gets fresh Client instances, so nothing a block kept carries
// over to the next reply's block in the same place.
let replyGeneration = 0
// A Client that failed (ui.fault): the band's hint, or a block. Left out until
// the next reply, so the band and the reply fall back to plain drawing (#189).
let isHintFaulted = false
let isBlockFaulted = false
// The band's request id (for focus moves into it) and its comment field's key.
let bandRequestId = ''
// The most rows classic's comment field grows to (#16); past it, it scrolls.
const FIELD_MAX_ROWS = 3

// The band's controls' generation: each end of a review draws them anew, which
// hands the keyboard back to the prompt (ui.ts, generational).
let bandGeneration = 0
// The same for classic's pane: q redraws its actions (views/navigator.tsx).
let paneGeneration = 0
let bandCommentSeq = 0
// Whether the navigator pane has been closed for fullscreen: closed once, from
// a drawing, where its close hook may not write $.state.
let isPaneClosedForFullscreen = false
// The band's focus leaving Synaptik's controls ends a review after this long,
// unless a block took the keyboard meanwhile; each leave is counted, so a later
// one supersedes an earlier wait.
const REVIEW_GRACE_MS = 300
// A review ended from the band leaves its ring on Synaptik's controls, whatever
// their keys: Claude Code keeps a ring in its place (#203). So the band draws
// none of them for this long, and the ring, with nothing of ours to stay on,
// goes back to the prompt.
const LET_GO_MS = 300
let isBandLettingGo = false
// How long the band's hint shows each of its lines.
const HINT_EVERY_MS = 3000
// Claude Code's key for the band and panes, named in the band.
const ENTRY_CHORD = 'ctrl+x tab'
let bandLeaves = 0
const PLACEHOLDER = 'Give me a sec to read through this.'

// `/synaptik help` (D39). Claude Code leads a command's output with its name
// (`synaptik:`), so no line here repeats it.
const HELP = [
  "turns the agent's reply into something you mark up in place — accept, reject,",
  'comment — and sends your marks back as one prompt.',
  '',
  '  /synaptik          open the navigator',
  '  /synaptik on       turn Synaptik on for this session',
  '  /synaptik off      turn it off for this session (/plugin disables it for good)',
  '  /synaptik log      what Synaptik observed, for bug reports',
  '  /synaptik help     this list',
].join('\n')

// The band's ring moving onto `element` of `plugin`'s (absent: off the band's
// elements). Another mod's element counts as leaving Synaptik's controls.
// Returns why the move is refused, if it is.
function bandFocus($: EngineInterface, plugin: string | undefined, element: string | undefined, by: string): string | undefined {
  const isOurs = plugin === undefined || plugin === 'synaptik'
  const key = isOurs ? baseKey(element ?? '') : ''
  observe(`band focus → ${isOurs ? key || '(off)' : `${plugin} ${element ?? ''}`} by ${by}`)
  if (key === NEXT_BLOCK || key === PREVIOUS_BLOCK || key === STEP_INTO || key === END_REVIEW) return 'synaptik: not a stop'
  // A click on the thread offer focuses it before it presses it: the band is
  // left as drawn, or the review's rows would go and the offer move from under
  // the pointer. Its press, or the next move, lets the review go.
  if (key === 'open-thread') return undefined
  const verb = VERBS.findIndex(v => v.key === key)
  if (verb >= 0 || key.startsWith(BAND_COMMENT_PREFIX)) {
    const isEntering = !holder
    holder = 'band'
    const r = held.review
    held = { ...held, review: { ...r, isActive: true, ...(verb >= 0 ? { verb } : {}), seq: r.seq + 1 } }
    if (isEntering) void suggestTray($)
  } else if (holder === 'reply') {
    // The ring moved within the band while the reply had the keys.
    releaseReview($)
  } else if (holder === 'band') {
    const asOf = bandLeaves += 1
    void $.clock.sleep(REVIEW_GRACE_MS).then(() => {
      if (holder === 'band' && bandLeaves === asOf) releaseReview($)
    })
  }
  $.ui.invalidate('ui.render')
  return undefined
}

// The compiled prompt is proposed in the empty prompt box after every change,
// as Claude Code proposes its own: → or Tab takes it, the box is where it is
// edited and sent, ctrl+c clears it (SPEC §7, *Sending*).
async function suggestTray($: EngineInterface) {
  // Off, Synaptik proposes nothing, not even a thread's late summary.
  if (!(await read($, isOn))) return
  try {
    const text = await compile($)
    if (!text) {
      // Nothing staged. There is no call to withdraw a suggestion, a blank one
      // cannot show, and emptying the box does not dismiss it — so replace ours
      // with something harmless to send, which guesses nothing about intent.
      if (isSuggested) {
        const shown = await $.prompt.suggest({ text: PLACEHOLDER })
        observe(`suggest placeholder: ${JSON.stringify(shown)}`)
      }
      isSuggested = false
      shortProposed = undefined
      $.ui.invalidate('ui.render')
      return
    }
    // Proposed as compiled. The box draws its cursor over the first cell, so the
    // first glyph hides under it until taken — a leading space to avoid that
    // looked worse (D30, revised 2026-10-28).
    // A few lines, so the box doesn't grow with every mark; taken, it is the
    // whole review (prompt.change). In a review or out of one: a suggestion shows
    // only while the box is empty, so the short one is never seen beside a draft.
    const proposed = preview(text)
    const shown = await $.prompt.suggest({ text: proposed })
    isSuggested = shown.isShown
    if (shown.isShown) shortProposed = proposed === text ? undefined : proposed
    observe(`suggest ${proposed.split('\n').length} of ${text.split('\n').length} lines: ${JSON.stringify(shown)}`)
    $.ui.invalidate('ui.render')
  } catch (err) {
    observe(`suggest failed: ${String(err)}`)
  }
}


// Set by session.start in a non-interactive session (claude -p, the SDK).
let isHeadless = false

// How many of the newest rows to read for the last turn, in turn: most turns
// fit the first; a long run of tool calls needs more. 4096 is what a read
// naming no number gets.
const TURN_READS = [64, 512, 4096]

// The last turn's text, from as few of the newest rows as hold it whole.
async function readLastTurn($: EngineInterface): Promise<{ text: string; rows: number }> {
  for (const last of TURN_READS) {
    const read = await $.session.messages({ last })
    // A ranged read can be refused (SessionMessagesDeny): the plain read then.
    const rows = Array.isArray(read) ? read : await $.session.messages()
    const turn = lastTurn(rows)
    if (turn.isBounded || rows.length < last || last === TURN_READS[TURN_READS.length - 1]) {
      return { text: turn.text, rows: rows.length }
    }
  }
  return { text: '', rows: 0 }
}

// Reads the last assistant reply from the transcript. A different reply than
// the one marked so far starts a fresh tray; the same one (a reload) keeps it.
async function adoptLastReply($: EngineInterface) {
  // `claude -p` and the SDK have no one to review: nothing is adopted, so the
  // hooks find no reply and fall through as with Synaptik off.
  if (isHeadless) return
  // The whole last turn, not its last message: text before a tool call is a
  // separate message and was left unmarkable.
  const { text, rows } = await readLastTurn($)
  observe(`adopt ${rows} messages, picked ${text.length} chars`)
  const before = await read($, lastText)
  // Blocks added at the end, as a background agent's follow-up adds them: the
  // review stays, marks and all, and the new blocks join it (#213).
  if (text !== before && grows(before, text)) {
    observe(`adopt: the reply grew, the review is kept`)
    await update($, lastText, () => text)
    // Proposed again: the turn may have staged an open comment, and its start
    // forgot the suggestion that was showing.
    await suggestTray($)
  } else if (text !== before) {
    await update($, lastText, () => text)
    // Start on the last block: a long reply leaves the terminal at its end, so
    // that is the block already on screen. Review runs upwards from there.
    const count = segment(text).filter(s => s.isBlock).length
    await update($, selected, () => Math.max(0, count - 1))
    await writeTray($, () => EMPTY)
    // A new reply keeps the threads, as threads on an earlier reply, switched
    // off; the new reply's blocks have none yet (D24, #194).
    await writeThreads($, all => keptForNewReply(all))
    offered = undefined
    await update($, isCommenting, () => false)
    held = { review: { ...START, selected: Math.max(0, count - 1), epoch: held.review.epoch + 1 }, acked: held.acked }
    holder = undefined
    replyGeneration += 1
    isHintFaulted = false
    isBlockFaulted = false
  }
  if (text) await openPane($)
}

// `/resume` and `/clear` end the conversation, and the process goes on under
// another session id with no session.start for it (SessionEndInput). So once the
// id has changed, the new transcript's reply is adopted, or a cleared one's none.
const READOPT_EVERY_MS = 250
const READOPT_TRIES = 20
async function readoptAfter($: EngineInterface, ended: string) {
  for (let n = 0; n < READOPT_TRIES; n += 1) {
    try {
      await $.clock.sleep(READOPT_EVERY_MS)
      if ((await $.session.id()) === ended) continue
      await adoptLastReply($)
      observe(`readopt after the session ended: ${(await read($, lastText)).length} chars`)
      // The box may still offer the review of the reply that is gone: offer the
      // new tray's instead (nothing staged: the placeholder).
      if (isSuggested) await suggestTray($)
      $.ui.invalidate('ui.render')
      return
    } catch (err) {
      observe(`readopt: ${String(err)}`)
      return
    }
  }
  observe('readopt: the session id never changed')
}

// Opened unasked (a new reply, a reload) the pane waits undrawn below 144
// columns; opened from the person's press it is placed at any width. When it
// waits or is closed, the band offers that press.
async function openPane($: EngineInterface, focus = false) {
  // Fullscreen has no navigator (D41).
  if (isFullscreen) return
  isPaneClosedForFullscreen = false
  const rows = classicRows(await read($, lastText), screen)
  const opened = await $.ui.open({
    id: PANE,
    title: 'Synaptik',
    columns: PANE_COLUMNS,
    rows,
    ...(focus ? { focus: true as const } : {}),
  })
  await update($, isPaneShown, () => opened.isPlaced)
  // Pinning can fail (the pane not drawn yet); it must not abort the caller —
  // session.start adopts the reply around this call.
  const pinned = await $.ui
    .scroll({ in: PANE, to: { key: PANE_ANCHOR }, block: 'start' })
    .catch((err: unknown) => ({ deny: String(err) }))
  observe(
    `pane open ${JSON.stringify(opened)} · asked rows=${rows} (screen ${screen.columns}×${screen.rows}) · pin ${JSON.stringify(pinned)}`,
  )
}

// Moves the selection and brings the block into view in the transcript. The
// transcript only scrolls while answering the person's own input.
async function moveSelection($: EngineInterface, by: number) {
  // While a turn runs the reply on screen is not the one adopted (SPEC §2).
  if (await read($, isWorking)) return
  await finishComment($)
  const count = segment(await read($, lastText)).filter(s => s.isBlock).length
  const before = await read($, selected)
  blockOffset = 0
  await update($, selected, s => Math.max(0, Math.min(count - 1, s + by)))
  await reveal($, before, await read($, selected), count)
}

// The tray (src/tray.ts) as $.state holds it: two atoms, marks and comments.
async function readTray($: EngineInterface): Promise<Tray> {
  return { marks: await read($, marks), comments: (await read($, comments)) as Record<number, string> }
}

async function writeTray($: EngineInterface, change: (tray: Tray) => Tray) {
  const before = await readTray($)
  const changed = change(before)
  await update($, marks, () => ({ ...changed.marks }))
  await update($, comments, () => ({ ...changed.comments }))
  // A part just marked takes its thread out of the review: the last thing the
  // person did on it wins (#238). The thread is kept, and d reopens it.
  const all = threadsByKey(await read($, threads))
  for (const key of newlyMarked(before.marks, changed.marks)) {
    if (all[key]?.included) await changeThread($, key, t => ({ ...t, included: false, isIncludeSet: true }))
  }
}

async function toggle($: EngineInterface, i: Part, mark: Mark) {
  await writeTray($, tray => toggleMark(tray, i, mark))
  await suggestTray($)
}

async function runVerb($: EngineInterface, verb: string) {
  if (await read($, isWorking)) return
  const i = await read($, selected)
  if (verb === 'verb-accept') return toggle($, i, 'accept')
  if (verb === 'verb-reject') return toggle($, i, 'reject')
  if (verb === 'verb-discuss') return $.ui.toast('discuss: phase 2')
  const existing = (await read($, comments))[i] ?? ''
  await update($, commentSeed, () => existing)
  await update($, commentSeq, n => n + 1)
  await update($, isCommenting, () => true)
  // A focus move that fails costs only the focus, never the comment around it.
  const moved = await $.ui
    .focus({ requestId: PANE, key: commentKey(await read($, commentSeq)) })
    .catch((err: unknown) => ({ deny: String(err) }))
  observe(`focus comment-input: ${JSON.stringify(moved)}`)
}

// Drops the block's comment and its mark and returns to the menu.
async function cancelComment($: EngineInterface, i: number, refocus = true) {
  await writeTray($, tray => dropComment(tray, i))
  if (refocus) return leaveComment($)
  await update($, isCommenting, () => false)
  await suggestTray($)
}

// Hands focus from the comment field back to ✎ in the menu before the field
// goes, so the ring keeps a stop and ←→ keep working.
async function leaveComment($: EngineInterface) {
  const moved = await $.ui
    .focus({ requestId: PANE, key: 'verb-comment' })
    .catch((err: unknown) => ({ deny: String(err) }))
  observe(`leave comment → verb-comment: ${JSON.stringify(moved)}`)
  await finishComment($)
}

// Leaving an open comment line finishes it: empty, it is dropped; with text,
// it is staged as if ⏎ had been pressed.
async function finishComment($: EngineInterface) {
  if (!(await read($, isCommenting))) return
  const i = await read($, selected)
  const text = (await read($, comments))[i] ?? ''
  observe(`finish comment on ${i}: ${JSON.stringify(text)}`)
  await writeTray($, tray => finishTrayComment(tray, i))
  await update($, isCommenting, () => false)
  await suggestTray($)
}

// A main-loop turn draws the reply and the band as Claude Code's own while it
// runs: the review's elements go, and the keyboard with them. So the review ends
// when the turn starts, as typing in the prompt ends it. An open comment is kept
// as a draft, neither staged nor dropped: the turn may be a background agent's,
// not the person's doing, and they never pressed ⏎. `c` on its block reopens
// the text (#213). Nothing is proposed: the turn's start forgets the suggestion
// that is showing, and the adoption after the turn proposes the review again.
async function letGoForTurn($: EngineInterface) {
  const open = held.review.editing
  if (open) await writeTray($, tray => draftComment(tray, open.index, open.text))
  // A field in the band or the pane drafts its text as it is typed.
  await update($, isCommenting, () => false)
  releaseReview($)
}

// The compiled prompt: src/compile.ts, over the adopted reply's blocks.
async function compile($: EngineInterface): Promise<string> {
  const blocks = segment(await read($, lastText)).filter(s => s.isBlock)
  const tray = await readTray($)
  const all = await read($, threads)
  return compileTray(blocks, tray.marks, tray.comments, summaries(all), earlierSummaries(all))
}

// Brings the selected block into view, as far as the transcript allows.
async function reveal($: EngineInterface, before: number, now: number, count: number) {
  // The transcript can be scrolled to a whole row only, never to a block in a
  // reply, and a reply taller than the window always lands on its top. So:
  // entering the first third of the blocks brings the reply's top into view;
  // entering the last third brings the row after it (the turn's duration) to the
  // window's bottom, which shows the reply's end. The middle is the person's to
  // scroll (the wheel, PgUp/PgDn).
  const topThird = Math.ceil(count / 3)
  const bottomThird = count - Math.ceil(count / 3)
  // Best effort: a scroll that fails costs only the view, never the move.
  const failed = (err: unknown) => ({ deny: String(err) })
  if (replyRequestId && now < topThird && before >= topThird) {
    const shown = await $.ui.scroll({ to: { requestId: replyRequestId }, block: 'start' }).catch(failed)
    observe(`reveal reply top: ${JSON.stringify(shown)}`)
  }
  if (now >= bottomThird && before < bottomThird) {
    if (!turnRowId) return observe('reveal reply end: no turn row seen')
    const shown = await $.ui.scroll({ to: { requestId: turnRowId }, block: 'end' }).catch(failed)
    observe(`reveal reply end via ${turnRowId.slice(0, 12)}: ${JSON.stringify(shown)}`)
  }
}

// --- Fullscreen: the review in the reply (D41) -----------------------------

// Closes the navigator pane once, from a drawing: fullscreen has none. Not
// awaited — a drawing cannot wait on a close.
function closePaneForFullscreen($: EngineInterface) {
  if (isPaneClosedForFullscreen) return
  isPaneClosedForFullscreen = true
  void $.ui.close({ id: PANE }).catch(() => undefined)
}

// The review as the blocks draw it: plain data, with the selection the hooks
// hold, active only while the reply or the band has the keyboard.
async function shownReview($: EngineInterface): Promise<Review> {
  return { ...held.review, selected: await read($, selected), isActive: held.review.isActive && holder !== undefined }
}

async function blockCount($: EngineInterface): Promise<number> {
  return segment(await read($, lastText)).filter(s => s.isBlock).length
}

// One action from the review, applied to the tray.
async function applyAction($: EngineInterface, a: Action) {
  if (a.kind === 'end') return releaseReview($)
  if (a.kind === 'mark') return toggle($, a.index, a.verb)
  // Only a press on the band is the person's own, which may switch the view.
  if (a.kind === 'discuss') return openThread($, a.index, holder === 'band')
  if (a.kind === 'comment') {
    const { index, text } = a
    await writeTray($, tray => finishTrayComment(draftComment(tray, index, text), index))
  } else if (a.kind === 'unmark') {
    const { index } = a
    const all = threadsByKey(await read($, threads))
    const cleared = clearedThreads(all, (await read($, marks))[index] !== undefined, index)
    const hasOwnThread = cleared.includes(String(index))
    await writeTray($, tray => (typeof index === 'number' ? clearBlock(tray, index, hasOwnThread) : clearMark(tray, index)))
    // The threads stay, out of the review (SPEC §5: clearing never destroys).
    for (const key of cleared) await changeThread($, key, t => ({ ...t, included: false, isIncludeSet: true }))
  } else {
    const { index } = a
    await writeTray($, tray => dropComment(tray, index))
  }
  await suggestTray($)
}

// The person typed in the prompt: the reply lets go of its selection and menu.
function releaseReview($: EngineInterface) {
  if (!holder) return
  if (holder === 'band') {
    isBandLettingGo = true
    // A sleep that fails ends the pause at once: the controls are back, as before #203.
    void $.clock.sleep(LET_GO_MS).catch(() => undefined).then(() => {
      isBandLettingGo = false
      $.ui.invalidate('ui.render')
    })
  }
  holder = undefined
  bandGeneration += 1
  held = { ...held, review: letGo(held.review) }
  $.ui.invalidate('ui.render')
}

// The keyboard path through the band: j / k between blocks, or between lines
// inside a code block.
async function bandMove($: EngineInterface, by: 1 | -1 | 0) {
  if (by !== 0 && held.review.line !== undefined) return steer($, { key: by > 0 ? 'down' : 'up' }, 'band')
  const count = await blockCount($)
  const before = await read($, selected)
  await update($, selected, s => Math.max(0, Math.min(count - 1, s + by)))
  await reveal($, before, await read($, selected), count)
  holder = 'band'
  const review = closed(held.review)
  held = { ...held, review: { ...review, selected: await read($, selected), isActive: true, seq: review.seq + 1 } }
  $.ui.invalidate('ui.render')
}

// A key from the band's hint: a Client the person clicked,
// which gets the raw keys. They go through the same steps as a clicked block's
// (src/review.ts): ↑/↓ between blocks, ←/→ and ⏎ through the actions,
// a / x / c / d, q, and a comment typed in place under its block.
async function steer($: EngineInterface, key: Key, by: 'hint' | 'band' = 'hint') {
  const count = await blockCount($)
  const scope = { first: 0, last: count - 1, comments: (await read($, comments)) as Record<string, string>, partCounts: partCounts(await read($, lastText)) }
  const before = await read($, selected)
  const s = press({ ...held.review, selected: before, isActive: true }, key, scope)
  if (!s) return
  holder = by
  held = { ...held, review: s.review }
  await update($, selected, () => s.review.selected)
  for (const a of s.actions) await applyAction($, a)
  await reveal($, before, s.review.selected, count)
  $.ui.invalidate('ui.render')
}

// An action from the band: a / x / c / d, or ⏎ on the action under its cursor.
// A comment opens a field in the band.
async function bandVerb($: EngineInterface, n: number) {
  const scope = { first: 0, last: (await blockCount($)) - 1, comments: (await read($, comments)) as Record<string, string> }
  const s = applyMenu({ ...held.review, selected: await read($, selected) }, n, scope)
  holder = 'band'
  // A comment opened from the band is typed in its field, which draws its own
  // cursor: none in place.
  const editing = s.review.editing ? { editing: { ...s.review.editing, cursor: -1 } } : {}
  held = { ...held, review: { ...s.review, ...editing } }
  for (const a of s.actions) await applyAction($, a)
  $.ui.invalidate('ui.render')
  if (!s.review.editing) return
  bandCommentSeq += 1
  const moved = await $.ui
    .focus({ requestId: bandRequestId, key: `${BAND_COMMENT_PREFIX}${bandCommentSeq}` })
    .catch((err: unknown) => ({ deny: String(err) }))
  observe(`band comment field: ${JSON.stringify(moved)}`)
}

async function bandComment($: EngineInterface, text: string, isDone: boolean) {
  const open = held.review.editing
  if (!open) return
  if (!isDone) {
    // Typed in the band's field, which shows its own cursor: none in place.
    held = { ...held, review: { ...held.review, editing: { ...open, text, cursor: -1 } } }
    return $.ui.invalidate('ui.render')
  }
  held = { ...held, review: { ...closed(held.review), seq: held.review.seq + 1 } }
  await applyAction($, { kind: 'comment', index: open.index, text })
  await $.ui.focus({ requestId: bandRequestId, key: generational(VERBS[2]!.key, bandGeneration) }).catch(() => undefined)
  $.ui.invalidate('ui.render')
}

// --- Threads (SPEC §8, D52): each a fork agent of its own, talked to in its
// view. Its summary and verdict are asked apart from it, after each of its turns.

// Synaptik's thread agents, by id; the thread each holds is found in the state
// by its agent (#194).
const threadAgents = new Set<string>()
// The agents the person has written to: an agent's first turn, before that, is
// its "ready" line, not part of the thread.
const spoken = new Set<string>()
// Threads whose agent is being started, so a second discuss meanwhile starts no
// second one.
const startingThreads = new Set<string>()
// Threads whose summary is being asked, by thread id, which the band names
// (`writing…`), and how many asks each has had, so only the latest one lands.
const summarizing = new Set<string>()
const summaryAsks = new Map<string, number>()
// A summary request that takes longer than this is cut (D52).
const SUMMARY_GIVES_UP_MS = 30_000
// The agent whose transcript is on screen, as the band last said; none for the
// main conversation's.
let viewedAgent: string | undefined
// The thread a discuss from the reply started or found: the band offers to open
// it, since a press in the reply can't switch the view (D52).
let offered: string | undefined
// The thread the band offers as last drawn: the one just discussed from the
// reply, or else the selected part's.
let bandOffer: string | undefined
// Each thread agent's newest row of its own, as its view last drew it: its
// latest answer, or its "ready" line before that. An opened view is scrolled to
// it, so it shows the thread, not the main conversation's history above it.
const newestRow = new Map<string, string>()
// How long the view takes to draw its rows once switched to.
const VIEW_DRAWN_MS = 150

// A block's margin glyph for its thread: ❝ while it is in the review. An
// excluded thread shows nothing, as a cleared comment shows no ✎; discuss still
// reopens it (#238).
function threadGlyph(all: Readonly<Record<string, Thread>>, key: number | string): string | undefined {
  return hasThread(all, key) && all[String(key)]?.included ? THREAD_GLYPH : undefined
}

// The margin of a block's lines: a line's mark, or ❝ where it has a thread.
function lineGlyphs(marked: Readonly<Record<string, Mark>>, all: Readonly<Record<string, Thread>>, block: number): Record<string, string> {
  const glyphs: Record<string, string> = {}
  for (const line of Object.keys(lineMarks(all, block))) {
    const glyph = threadGlyph(all, lineKey(block, Number(line)))
    if (glyph) glyphs[line] = glyph
  }
  for (const [line, mark] of Object.entries(lineMarks(marked, block))) glyphs[line] = GLYPH[mark]
  return glyphs
}

// What a thread is about: its block, or a code line or table row in it.
async function threadAnchor($: EngineInterface, key: string): Promise<Anchor | undefined> {
  const block = segment(await read($, lastText)).filter(s => s.isBlock)[Number(key.split('.')[0])]?.text
  return block === undefined ? undefined : anchorOf(block, key)
}

// The threads live in $.state, which a mod reload keeps; a resume starts
// without them (#276).
async function writeThreads($: EngineInterface, change: (all: Record<string, Thread>) => Record<string, Thread>) {
  await update($, threads, change)
}

// A thread changed, by its id. On the reply under review, a mark on its part
// still wins (#238).
async function changeThreadById($: EngineInterface, id: string, change: (t: Thread) => Thread) {
  const marked = await read($, marks)
  await writeThreads($, all => {
    const t = all[id]
    if (!t) return all
    const changed = change(t)
    return { ...all, [id]: changed.isEarlier ? changed : markFirst(changed, marked[changed.key] !== undefined) }
  })
  $.ui.invalidate('ui.render')
}

// The thread on a key of the reply under review, changed.
async function changeThread($: EngineInterface, key: string, change: (t: Thread) => Thread) {
  const id = threadIdOf(await read($, threads), key)
  if (id) await changeThreadById($, id, change)
}

// The thread whose agent is on screen, if it is one of Synaptik's, on the reply
// under review or an earlier one.
async function viewedThread($: EngineInterface): Promise<{ threadId: string; agentId: string; thread: Thread } | undefined> {
  if (!viewedAgent || !threadAgents.has(viewedAgent)) return undefined
  const all = await read($, threads)
  const threadId = threadIdByAgent(all, viewedAgent)
  return threadId ? { threadId, agentId: viewedAgent, thread: all[threadId]! } : undefined
}

// The block's thread agent: its own while Claude Code still lists it, else a new
// one, started with the thread so far when it replaces one that was dropped.
async function threadAgentFor($: EngineInterface, key: string, isReplacing = false): Promise<string | undefined> {
  const all = await read($, threads)
  const threadId = threadIdOf(all, key)
  const known = threadId ? all[threadId] : undefined
  // A known agent is kept: an ended one isn't in `$.agent.list()`, yet its view
  // still opens. Only the view's own refusal says it was dropped (viewThread).
  if (known?.agentId && !isReplacing) {
    threadAgents.add(known.agentId)
    return known.agentId
  }
  const anchor = known?.anchor ?? (await threadAnchor($, key))
  if (anchor === undefined) return undefined
  const t = known ?? newThread(key, anchor)
  if (startingThreads.has(key)) return undefined
  startingThreads.add(key)
  const generation = replyGeneration
  try {
    const label = agentLabel(anchor, key)
    const spawned = await $.agent.spawn({ prompt: firstPrompt(t), description: label, subagentType: 'fork' })
    observe(`thread ${key} agent: ${JSON.stringify(spawned)}${isReplacing ? ` (replacing ${t.agentId}, dropped)` : ''}`)
    if (spawned.deny) {
      $.ui.toast(`couldn't start the thread: ${spawned.deny}`)
      return undefined
    }
    // The id is core's to give, and may be missing: then it is the newest agent
    // listed under this label that isn't one of Synaptik's already.
    const id =
      spawned.agentId ??
      (await $.agent.list())
        .filter(a => a.description === label && !threadAgents.has(a.id))
        .sort((x, y) => y.startTime - x.startTime)[0]?.id
    if (!id) {
      $.ui.toast("couldn't start the thread: Claude Code didn't report it")
      return undefined
    }
    threadAgents.add(id)
    if (threadId) await changeThreadById($, threadId, now => ({ ...now, agentId: id }))
    else {
      // A new reply landed while the agent started: the thread is on an earlier
      // reply, as the reply would have left it, and nothing is offered on this one.
      const isMovedOn = replyGeneration !== generation
      const started = { ...t, agentId: id }
      await writeThreads($, now => ({ ...now, [nextThreadId(now)]: isMovedOn ? keptForNewReply({ started }).started! : started }))
      $.ui.invalidate('ui.render')
      if (isMovedOn) {
        observe(`thread ${key}: a new reply came while its agent started; kept on the earlier reply`)
        return undefined
      }
    }
    return id
  } catch (err) {
    observe(`thread ${key} agent failed: ${String(err)}`)
    $.ui.toast("couldn't start the thread")
    return undefined
  } finally {
    startingThreads.delete(key)
  }
}

// The agent's view, on the person's own press, asked first, before anything
// slower. A just-started agent can take a moment to appear in the tasks list,
// which the view needs: tried again briefly. One Claude Code dropped is
// replaced, its prompt carrying the thread so far. A press that isn't the
// person's is refused at once.
async function viewThread($: EngineInterface, key: string, id: string, isRetry = false): Promise<boolean> {
  for (let attempt = 1; attempt <= 30; attempt += 1) {
    const viewed = await $.ui.view({ agentId: id }).catch((err: unknown) => ({ deny: String(err) }))
    if (!viewed.deny) {
      observe(`thread ${key} view: opened${attempt > 1 ? ` (try ${attempt})` : ''}`)
      if (offered === key) offered = undefined
      releaseReview($)
      await toNewestRow($, key, id)
      return true
    }
    if (attempt === 1) observe(`thread ${key} view: ${viewed.deny}`)
    if (viewed.deny.includes('person')) return false
    // Gone: Claude Code dropped it, or a resume left it behind ("cannot be
    // opened"). One just started is listed; one that isn't is replaced.
    const isGone = viewed.deny.includes('no agent') || !(await $.agent.list()).some(a => a.id === id)
    if (isGone && !isRetry) {
      const replaced = await threadAgentFor($, key, true)
      return replaced ? viewThread($, key, replaced, true) : false
    }
    await $.clock.sleep(100)
  }
  return false
}

// The opened view scrolled to the thread's newest row, once drawn: still within
// the person's press, which a scroll needs.
async function toNewestRow($: EngineInterface, key: string, id: string) {
  await $.clock.sleep(VIEW_DRAWN_MS).catch(() => undefined)
  const row = newestRow.get(id)
  if (!row) return observe(`thread ${key} view: no row of its own drawn yet`)
  const scrolled = await $.ui.scroll({ to: { requestId: row }, block: 'end' }).catch((err: unknown) => ({ deny: String(err) }))
  observe(`thread ${key} view to its newest row: ${JSON.stringify(scrolled)}`)
}

// d or ❝ discuss: the block's thread agent, started or found. Pressed on the
// band, its view opens at once; from the reply the band offers it (D52). The
// classic renderer has no threads.
async function openThread($: EngineInterface, index: number | string, isPersonsPress: boolean) {
  if (!isFullscreen) return $.ui.toast('threads are fullscreen only')
  const key = String(index)
  const id = await threadAgentFor($, key)
  if (!id) return
  if (isPersonsPress && (await viewThread($, key, id))) return
  // From the reply nothing tells a dead agent (the view is refused for the
  // press first, and a stopped one's transcript still reads): the band's offer,
  // pressed, finds out and replaces it (D52).
  offered = key
  $.ui.invalidate('ui.render')
}

// The band's `▸ back to discussion`, pressed.
async function openOffered($: EngineInterface) {
  const key = bandOffer
  observe(`thread offer pressed: ${key ?? '(none)'}`)
  if (key === undefined) return
  const known = threadsByKey(await read($, threads))[key]?.agentId
  const id = known ?? (await threadAgentFor($, key))
  if (id) await viewThread($, key, id)
}

// The person wrote to a thread's agent in its view: their message joins the
// thread, on whichever reply it is.
async function onTypedToThread($: EngineInterface, agentId: string, text: string) {
  if (!threadAgents.has(agentId) || !text) return
  spoken.add(agentId)
  const id = threadIdByAgent(await read($, threads), agentId)
  if (id) await changeThreadById($, id, t => withTurn(t, 'person', text))
}

// One of a thread agent's turns ended with an answer: it joins the thread, and
// its summary and verdict are asked. Its first turn, its "ready" line, before
// the person wrote, isn't the thread's.
async function onThreadTurn($: EngineInterface, agentId: string, answer: string) {
  if (!threadAgents.has(agentId)) return
  const all = await read($, threads)
  const id = threadIdByAgent(all, agentId)
  if (!id) return
  if (!spoken.has(agentId)) {
    observe(`thread ${all[id]!.key}: its agent is ready`)
    // Kept with the thread, so its view draws the block above it after a mod reload.
    await changeThreadById($, id, t => ({ ...t, ready: answer.trim() }))
    return
  }
  await changeThreadById($, id, t => withTurn(t, 'agent', answer))
  if (await read($, isOn)) void askSummary($, id)
}

// The summary and verdict, asked after the agent's own conversation in one
// request from its cache, with no tool and nothing in its view (D52). It runs
// apart from the hook that heard the turn end, and is cut after a while; one
// that fails leaves the last summary as it was.
async function askSummary($: EngineInterface, id: string) {
  const t = (await read($, threads))[id]
  const agentId = t?.agentId
  if (!t || !agentId || !hasAnswer(t)) return
  const key = t.key
  const ask = (summaryAsks.get(id) ?? 0) + 1
  summaryAsks.set(id, ask)
  const at = t.answers
  summarizing.add(id)
  $.ui.invalidate('ui.render')
  const controller = typeof AbortController === 'undefined' ? undefined : new AbortController()
  if (controller) void $.clock.sleep(SUMMARY_GIVES_UP_MS).then(() => controller.abort(), () => undefined)
  try {
    const r = await $.model.complete({ from: { agentId }, prompt: summaryRequest(t) }, controller ? { signal: controller.signal } : undefined)
    if (!r.isAnswered) return observe(`thread ${key} summary: ${r.reason}`)
    const parsed = parseSummary(r.text)
    observe(`thread ${key} summary: ${r.usage.cache_read_input_tokens} cached, ${r.usage.cache_creation_input_tokens} written, ${r.usage.output_tokens} out · verdict ${parsed.verdict ?? 'none'} · switch ${t.isIncludeSet ? 'set by the person' : 'the verdict\'s'}`)
    if (summaryAsks.get(id) !== ask) return
    const now = (await read($, threads))[id]
    if (!now || now.agentId !== agentId) return
    // A new reply came meanwhile and switched it off: the summary lands, the
    // switch stays off (#194).
    const isMovedOn = now.isEarlier === true && t.isEarlier !== true
    await changeThreadById($, id, held => withSummary(held, isMovedOn ? { summary: parsed.summary } : parsed, at))
    await suggestTray($)
  } catch (err) {
    observe(`thread ${key} summary failed: ${String(err)}`)
  } finally {
    if (summaryAsks.get(id) === ask) summarizing.delete(id)
    $.ui.invalidate('ui.render')
  }
}

async function toggleInclude($: EngineInterface, id: string) {
  // No switch is drawn before the first answer; a press that raced it does nothing.
  const t = (await read($, threads))[id]
  if (!t || !hasAnswer(t)) return
  // Switched on, the thread is what the review sends for this part: its mark
  // goes, a comment's text kept for c, as Backspace keeps it (#238). A thread on
  // an earlier reply has no part marked.
  if (!t.included && !t.isEarlier) await writeTray($, tray => clearMark(tray, t.key))
  await changeThreadById($, id, now => ({ ...now, included: !now.included, isIncludeSet: true }))
  await suggestTray($)
  // Switched on, it has to send something: a summary is asked at once.
  const after = (await read($, threads))[id]
  if (after && needsSummary(after)) await askSummary($, id)
}

// After a mod reload: the threads' agents are Synaptik's again.
async function reclaimAgents($: EngineInterface) {
  for (const t of Object.values(await read($, threads))) {
    if (!t.agentId) continue
    threadAgents.add(t.agentId)
    if (t.answers > 0 || t.turns?.some(turn => turn.role === 'person')) spoken.add(t.agentId)
  }
}

// Synaptik back on: the summaries of the turns it missed.
async function catchUpSummaries($: EngineInterface) {
  for (const [id, t] of Object.entries(await read($, threads))) if (hasAnswer(t) && t.answers > t.summarizedAt) void askSummary($, id)
}

// What hangs under the latest reply in a thread's view (D52): the summary that
// goes with the review, set off as a quote; or a line saying why there's none.
const WRITING_SUMMARY = 'Writing the summary…'

function summaryUnder(id: string, t: Thread): { text: string; isQuote: boolean } {
  if (summarizing.has(id) && !t.summary) return { text: WRITING_SUMMARY, isQuote: false }
  if (!t.included) return { text: fateLabel(t), isQuote: false }
  if (!t.summary?.trim()) return { text: '✓ included in the review · nothing to send yet', isQuote: false }
  return { text: t.summary.trim(), isQuote: true }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    isHeadless = !e.isInteractive
    if (isHeadless) return next(e)
    await $.command.register({
      name: 'synaptik',
      description: "Review the agent's reply in place · help for more",
      argumentHint: '[help|on|off|log]',
      // So `off` works while a turn runs, when a drawing gone wrong hurts most.
      immediate: true,
    })
    // A resumed session (and every reload of this mod) already has a reply.
    await adoptLastReply($)
    await reclaimAgents($)
    return next(e)
  }).catch(($, e, next) => next(e))

  on('session.end', async ($, e, next) => {
    const result = await next(e)
    if (!isHeadless && (e.reason === 'resume' || e.reason === 'clear')) void readoptAfter($, e.sessionId)
    return result
  }).catch(($, e, next) => next(e))

  // `/synaptik` and its subcommands (D39, SPEC §10).
  on('command.run', { command: 'synaptik' }, async ($, e) => {
    const args = (e.args ?? '').trim()
    if (args === '') {
      if (!(await read($, isOn))) return { text: 'off for this session · /synaptik on turns it back on' }
      if (!(await read($, lastText))) return { text: 'nothing to respond to yet — the navigator opens on the next reply' }
      // Fullscreen has no navigator (D41): the review starts in the reply.
      if (isFullscreen) return { text: 'ctrl+x tab, or a click on the band\'s hint, to review the reply' }
      await openPane($, true)
      return {}
    }
    if (args === 'help') return { text: HELP }
    if (args === 'on' || args === 'off') {
      const wanted = args === 'on'
      const was = await read($, isOn)
      await update($, isOn, () => wanted)
      // Off, no summary is asked after a thread's turn; on asks the ones missed.
      if (wanted && !was) await catchUpSummaries($)
      // Redraw at once: the reply, band and navigator read it.
      $.ui.invalidate('ui.render')
      const now = wanted ? 'on' : 'off for this session'
      if (was === wanted) return { text: `already ${now}` }
      return { text: wanted ? 'on' : 'off for this session · /synaptik on turns it back on, /plugin disables it for good' }
    }
    if (args === 'log') return { text: observed.join('\n') || '(nothing observed yet)' }
    return { text: `unknown: /synaptik ${args}\n\n${HELP}` }
  }).catch(($, e, next) => next(e))

  // While a turn runs, a new reply is on its way and will replace the tray
  // (SPEC §5), so marking is off: the reply and the band draw as vanilla.
  // Since Claude Code 2.1.300 these also hear subagents' and teammates' turns,
  // told apart by `e.agentId`: only the main loop's turn brings a new reply, so
  // only it switches marking off and on.
  on('turn.start', async ($, e, next) => {
    if (e.agentId) return next(e)
    await letGoForTurn($)
    isSuggested = false
    shortProposed = undefined
    await update($, isWorking, () => true)
    return next(e)
  }).catch(($, e, next) => next(e))

  on('turn.complete', async ($, e, next) => {
    // A thread's agent ended a turn: its answer joins the thread, and its summary
    // is asked, apart from this hook (D52).
    if (e.agentId) {
      const id = e.agentId
      if (threadAgents.has(id) && e.reason === 'answer') await onThreadTurn($, id, e.answer).catch(err => observe(`thread agent ${id} turn failed: ${String(err)}`))
      return next(e)
    }
    await adoptLastReply($)
    await update($, isWorking, () => false)
    return next(e)
  }).catch(($, e, next) => next(e))

  // What the person types in a thread agent's view joins the thread (D52).
  // Every row passes on unchanged.
  on('session.append', async ($, e, next) => {
    if (!e.agentId || !threadAgents.has(e.agentId)) return next(e)
    const result = await next(e)
    const isTyped = e.message.role === 'user' && (e.origin?.kind === 'composer' || e.origin?.kind === 'bridge')
    if (isTyped) {
      const text = e.message.content.map(b => (b.type === 'text' && typeof b.text === 'string' ? b.text : '')).join('\n')
      void onTypedToThread($, e.agentId, typedInView(text)).catch(err => observe(`thread agent ${e.agentId} typed failed: ${String(err)}`))
    }
    return result
  }).catch(($, e, next) => next(e))

  // A thread agent's reports are consumed: the main conversation gets no notice
  // and starts no turn. What it did reaches it only in the thread's summary,
  // which the person sends (D52). Synaptik on or off: the agent is its own.
  on('agent.report', async ($, e, next) => {
    // Any fork Synaptik spawned is a thread's, whatever became of its thread
    // (cleared by a new reply, lost to a reload): known by who spawned it, not
    // by state that may be gone.
    const isOurs = threadAgents.has(e.agentId) || (e.provider?.plugin === 'synaptik' && e.subagentType === 'fork')
    if (!isOurs) return next(e)
    observe(`thread agent ${e.agentId} report (${e.status}): kept from the main conversation`)
    return { consumed: 'kept in its Synaptik thread' }
  }).catch(($, e, next) => next(e))

  // The row after a turn, remembered so the reply's end can be scrolled into
  // view. Drawn by Claude Code unchanged.
  // Every turn row on screen is redrawn, older ones too: the newest is the one
  // first seen last, not the one drawn last.
  on('ui.render', { component: 'TurnDuration' }, ($, e, next) => {
    if (!turnRowsSeen.has(e.requestId)) {
      turnRowsSeen.add(e.requestId)
      turnRowId = e.requestId
      observe(`turn row ${e.requestId.slice(0, 12)}`)
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  // The band's hint, clicked: the review starts, and its keys steer it.
  on('ui.message', { component: 'AbovePrompt' }, async ($, e, next) => {
    const d = (e.data ?? {}) as { kind?: string; key?: string; ctrl?: boolean; shift?: boolean; meta?: boolean }
    if (d.kind === 'start') {
      await bandMove($, 0)
      holder = 'hint'
      void suggestTray($)
      $.ui.invalidate('ui.render')
    }
    if (d.kind === 'key' && d.key) await steer($, { key: d.key, ctrl: d.ctrl, shift: d.shift, meta: d.meta })
    return next(e)
  }).catch(($, e, next) => next(e))


  // A Client failed: leave it out from now on, so the band draws its hint as
  // plain text (ctrl+x tab still starts a review) and the reply is drawn without
  // block Clients. Tried again on the next reply.
  on('ui.fault', async ($, e, next) => {
    observe(`fault: ${e.module} ${e.element} (${e.phase}): ${e.reason}`)
    if (e.module.endsWith('hint.tsx')) isHintFaulted = true
    if (e.module.endsWith('block.tsx')) {
      isBlockFaulted = true
      releaseReview($)
    }
    return next(e)
  }).catch(($, e, next) => next(e))


  // --- The reply: the selected block's marker and in-place menu -------------

  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    if (e.surface !== 'terminal') return next(e)
    // A thread's agent in view: its replies draw as it wrote them, and the
    // latest one has the thread's summary hung under it, labelled by its fate
    // (D52). Its other rows draw as they would anywhere.
    const inView = viewedAgent && (await read($, isOn)) ? await viewedThread($) : undefined
    if (inView) {
      const last = inView.thread.latest ?? ''
      const piece = e.props.text.trim()
      // Its "ready" line: the block it discusses drawn above it, as the reply
      // drew it, since the prompt row above shows the block as raw text (D52).
      if (piece && inView.thread.ready?.endsWith(piece)) {
        if (!last) newestRow.set(inView.agentId, e.requestId)
        const anchor = inView.thread.anchor
        const drawn = await next(e)
        const { Box, Markdown } = $.ui.resolve(e)
        const width = Math.max(1, (e.viewport?.columns ?? screen.columns) - 4)
        const block = anchor.part ? rowRecord(anchor.part.source) : forPane(anchor.block, width)
        return (
          <Box flexDirection="column">
            <Box flexDirection="column" marginTop={1} marginLeft={2}>
              <Markdown text={block} dimColor />
            </Box>
            {drawn}
          </Box>
        )
      }
      if (!piece || !last.endsWith(piece)) return next(e)
      newestRow.set(inView.agentId, e.requestId)
      const drawn = await next(e)
      const { Box, Text } = $.ui.resolve(e)
      const under = summaryUnder(inView.threadId, inView.thread)
      return (
        <Box flexDirection="column">
          {drawn}
          {under.isQuote ? (
            // The summary that goes: after a blank row, as a quote, a bar on
            // every wrapped row (a Box takes no one-sided border).
            <Box marginTop={1} marginLeft={2}>
              <Text dimColor>{quoted(under.text, (e.viewport?.columns ?? screen.columns) - 4)}</Text>
            </Box>
          ) : (
            // Why there's no quote, in the same place, in the switch's glyphs.
            <Box marginTop={1} marginLeft={2}>
              <Text dimColor>{under.text}</Text>
            </Box>
          )}
        </Box>
      )
    }
    if (!(await read($, isOn)) || (await read($, isWorking))) return next(e)

    const text = e.props.text
    const target = await read($, lastText)
    if (text.trim() === '' || !target.includes(text.trim())) return next(e)
    if (text.length > MAX_DRAWN) return next(e)

    replyRequestId = e.requestId
    if (e.viewport) screen = { columns: e.viewport.columns, rows: e.viewport.rows }
    const { Box, Text, Button, Markdown } = $.ui.resolve(e)
    const segments = segment(text)
    // Where this piece's blocks start in the whole reply, so numbering runs
    // across the pieces of a reply split around tool calls.
    const offset = segment(target.slice(0, target.indexOf(text.trim()))).filter(s => s.isBlock).length
    const sel = await read($, selected)
    const marked = await read($, marks)
    const threadsNow = threadsByKey(await read($, threads))
    const commented = (await read($, comments)) as Record<number, string>
    const isTyping = await read($, isCommenting)
    const cursor = isNavigatorFocused ? await read($, focusedVerb) : ''

    // Draw only when there is something to show: while reviewing, or when a
    // block in this piece is marked or being commented. Otherwise pass the reply
    // through, so Claude Code and the mods beneath draw it as usual. Redrawing
    // takes the reply from every mod beneath (one mod redraws a reply), and
    // draws the transcript's text — bypassing any mod beneath that changes it
    // (D33).
    const pieceBlocks = segments.filter(s => s.isBlock).length

    // Fullscreen (D41): during a review every block is a Client, so a click on
    // one selects it and hands the reply the keyboard; each draws its block, its
    // mark, and, once selected, the menu and the comment typed in place. Outside a
    // review the reply is drawn as below — plain, so its text can be selected
    // (a Client holds the pointer, and the transcript selects nothing in it).
    if (e.viewport?.isFullscreen) {
      isFullscreen = true
      if (await read($, isPaneShown)) closePaneForFullscreen($)
    }
    if (e.viewport?.isFullscreen && holder && !isBlockFaulted) {
      const review = await shownReview($)
      const staged = commented as Record<string, string>
      // A move crosses the reply's pieces: the bounds are the whole reply's.
      const count = await blockCount($)
      const stepCounts = partCounts(target)
      let n = offset - 1
      return (
        <Box flexDirection="column" marginTop={1}>
          {segments.map((seg, k) => {
            const bullet = k === 0 && e.props.isFirstOfReply ? BULLET : undefined
            if (!seg.isBlock) {
              return (
                <Box flexDirection="row" marginTop={seg.hasGapBefore ? 1 : 0}>
                  <Box width={MARGIN} flexShrink={0}>
                    <Text>{bullet ?? ''}</Text>
                  </Box>
                  <Box flexGrow={1}>
                    <Markdown text={seg.text} />
                  </Box>
                </Box>
              )
            }
            n += 1
            const mark = marked[n]
            return (
              <Box flexDirection="column" marginTop={seg.hasGapBefore ? 1 : 0}>
                {h('Client', {
                  key: `block-${replyGeneration}-${n}`,
                  module: './client/block.tsx',
                  props: {
                    index: n,
                    text: seg.text,
                    indent: seg.indent,
                    ...(mark ? { glyph: GLYPH[mark] } : threadGlyph(threadsNow, n) ? { glyph: threadGlyph(threadsNow, n)! } : {}),
                    ...(bullet ? { bullet } : {}),
                    first: 0,
                    last: count - 1,
                    review,
                    acked: held.acked,
                    comments: staged,
                    partCounts: stepCounts,
                    lineGlyphs: lineGlyphs(marked, threadsNow, n),
                    lineMarks: lineMarks(marked, n),
                  },
                })}
              </Box>
            )
          })}
        </Box>
      )
    }

    const isMarkedHere = [...Object.keys(marked), ...Object.keys(threadsNow).filter(k => threadGlyph(threadsNow, k))].some(
      k => Number(k) >= offset && Number(k) < offset + pieceBlocks,
    )
    const isTypingHere = isTyping && sel >= offset && sel < offset + pieceBlocks
    if (!isNavigatorFocused && !isMarkedHere && !isTypingHere) return next(e)

    // The mod draws the reply itself (views/reply.tsx); each block's action
    // buttons run here.
    let index = offset - 1
    return ReplyView(
      { Box, Text, Button, Markdown },
      {
        isFirstOfReply: e.props.isFirstOfReply,
        segments: segments.map(seg => {
          if (!seg.isBlock) return { text: seg.text, isBlock: false, indent: seg.indent, hasGapBefore: seg.hasGapBefore }
          index += 1
          const i = index
          const isSelected = i === sel
          const mark = marked[i]
          return {
            text: seg.text,
            isBlock: true,
            indent: seg.indent,
            hasGapBefore: seg.hasGapBefore,
            glyph: mark
              ? GLYPH[mark]
              : (threadGlyph(threadsNow, i) ?? (Object.keys(lineGlyphs(marked, threadsNow, i)).length > 0 ? PARTLY : undefined)),
            // Background and menu only while the navigator holds the keyboard:
            // after Esc the reply reads as a plain reply again.
            isSelected: isSelected && isNavigatorFocused,
            // The comment line: live while it is typed, else once staged.
            comment: (isSelected && isTyping) || (commented[i] && mark === 'comment') ? (commented[i] ?? '') : undefined,
          }
        }),
        cursor,
      },
      key => runVerb($, key),
    )
  }).catch(($, e, next) => next(e))

  // --- Fullscreen: what the reply's blocks post, and who has the keyboard -----

  // A block's post: the review, and every action not yet confirmed. Each action
  // is applied once (src/review.ts, receive).
  on('ui.message', { component: 'AssistantMessage' }, async ($, e, next) => {
    const data = (e.data ?? {}) as { review?: Review; actions?: Numbered[] }
    const r = data.review
    observe(
      `block ${e.element}: holder=${holder ?? '-'} seq=${r?.seq}/${held.review.seq} epoch=${r?.epoch}/${held.review.epoch} ` +
        `sel=${r?.selected} editing=${r?.editing ? JSON.stringify(r.editing.text.slice(-12)) : '-'} ` +
        `actions=${JSON.stringify((data.actions ?? []).filter(a => a.id > held.acked).map(a => a.kind))}`,
    )
    const got = receive(held, data.review, data.actions ?? [])
    held = got.held
    const isEnd = got.apply.some(a => a.kind === 'end')
    if (data.review && !isEnd) {
      const isEntering = !holder
      holder = 'reply'
      if (isEntering) void suggestTray($)
    }
    for (const a of got.apply) await applyAction($, a)
    if (data.review && !isEnd) {
      const before = await read($, selected)
      await update($, selected, () => got.held.review.selected)
      await reveal($, before, got.held.review.selected, await blockCount($))
    }
    $.ui.invalidate('ui.render')
    return next(e)
  }).catch(($, e, next) => next(e))

  // The band's ring: in fullscreen it stops on Synaptik's actions only (j / k are
  // hotkeys, not stops). Landing on one starts the review (ctrl+x tab); leaving
  // them ends it — unless a block takes the keyboard (a click into the reply),
  // which its own post reports right after. `'*'`: a hook naming no plugin hears
  // only Synaptik's own elements, and the ring moving onto another mod's button
  // ends the review too.
  on('ui.focus', { component: 'AbovePrompt', plugin: '*' }, async ($, e, next) => {
    if (!isFullscreen) return next(e)
    const deny = bandFocus($, e.plugin, e.element, e.origin.kind)
    return deny ? { deny } : next(e)
  }).catch(($, e, next) => next(e))

  // Backspace while the band's review holds the keyboard: the selected block's
  // mark comes off, as after a click (#268). A hotkey is one letter or digit, so
  // the key is taken here, before the band handles it. With a comment open in the
  // band, it is the field's. Taken at once: a key not answered in 50 ms goes on,
  // and the unmark writes the tray and the suggestion.
  on('ui.key', { component: 'AbovePrompt', key: 'backspace' }, ($, e, next) => {
    if (holder !== 'band' || held.review.editing) return next(e)
    void steer($, { key: 'backspace' }, 'band').catch(err => observe(`band backspace failed: ${String(err)}`))
    return {}
  }).catch(($, e, next) => next(e))

  // An edit in the prompt box. A paste while a comment is open in the reply goes
  // into the comment instead: Claude Code hands every paste to the box. Any other
  // edit means the person is typing there, so the reply lets go.
  on('prompt.edit', async ($, e, next) => {
    const pasted = (holder === 'reply' || holder === 'hint') && !e.key ? paste(held.review, e.inputText) : undefined
    if (!e.key && e.inputText.length > 1) {
      observe(`paste of ${e.inputText.length} chars: holder=${holder ?? '-'} comment open=${held.review.editing ? 'yes' : 'no'} → ${pasted ? 'into the comment' : 'the prompt box'}`)
    }
    if (pasted) {
      held = { ...held, review: pasted }
      $.ui.invalidate('ui.render')
      return next({ ...e, inputText: '' })
    }
    releaseReview($)
    // A suggestion cannot show while the box holds text: when it is empty again,
    // propose the feedback again. The band's staged line names what ⏎ will do
    // with the box, so it is drawn again on every change.
    const box = await next(e)
    if (box.text === '') void suggestTray($)
    $.ui.invalidate('ui.render')
    // The feedback's glyphs coloured in the box (src/decorate.ts), from the first
    // keystroke: taking the suggestion is a prompt.change, which carries none.
    const paints = decorate(box.text)
    return paints.length > 0 ? { ...box, decorations: [...(box.decorations ?? []), ...paints] } : box
  }).catch(($, e, next) => next(e))

  // The same after a clear, an undo or a recalled history entry.
  on('prompt.change', async ($, e, next) => {
    const box = await next(e)
    // The shortened suggestion taken, most likely after an Esc we couldn't see:
    // the review is over, and the box gets the full text. Not awaited: the fill
    // raises this event again, one at a time.
    if (shortProposed && box.text === shortProposed) {
      shortProposed = undefined
      releaseReview($)
      const full = await compile($)
      if (full) {
        void $.prompt.fill({ text: full }).catch(err => {
          observe(`fill failed: ${String(err)}`)
          $.ui.toast('Synaptik: the box holds only part of your review. Clear it, then take the suggestion again')
        })
      }
    }
    if (box.text === '') void suggestTray($)
    $.ui.invalidate('ui.render')
    return box
  }).catch(($, e, next) => next(e))

  // --- The pane: classic's block viewer, ↑↓ via scroll, ←→ via the focus ring --

  on('ui.close', { id: PANE }, async ($, e, next) => {
    observe(`pane closed by ${e.origin.kind}`)
    // Closed for fullscreen, from a drawing: nothing to finish, and no $.state
    // writes there. isPaneShown is not read in fullscreen.
    if (isPaneClosedForFullscreen && e.origin.kind === 'plugin') {
      isNavigatorFocused = false
      return next(e)
    }
    await finishComment($)
    await update($, isPaneShown, () => false)
    isNavigatorFocused = false
    return next(e)
  }).catch(($, e, next) => next(e))

  on('ui.scroll', { component: 'Pane', requestId: PANE }, async ($, e, next) => {
    observe(
      `scroll by=${e.by} offset=${e.offset} rows=${e.contentRows}/${e.bodyRows} ${e.origin.kind}${e.pointer ? ' wheel' : ''}`,
    )
    if (e.origin.kind !== 'person' || e.by === 0) return next(e)
    // The wheel or a trackpad over the pane (only they carry a pointer) moves
    // nothing: blocks are the keys' to move, and a wheel is reached for to
    // scroll the reply (#62). The window stays pinned, so ↑/↓ keep working.
    if (e.pointer) return next({ ...e, offset: 1 })
    // Home and End scroll by the whole tree (contentRows), a page key by the
    // window (bodyRows), an arrow by a row: Home/End jump to the first or last
    // block (#63). On a MacBook keyboard, Fn+← and Fn+→ send them.
    if (Math.abs(e.by) >= e.contentRows) {
      await moveSelection($, e.by < 0 ? -Infinity : Infinity)
      return next({ ...e, offset: 1 })
    }
    // A page key scrolls by more than a row: read further into the selected
    // block instead of moving to another (classic, #31).
    if (Math.abs(e.by) > 1) {
      blockOffset = Math.max(0, blockOffset + Math.sign(e.by) * Math.max(1, blockTextRows - 1))
      $.ui.invalidate('ui.render')
      return next({ ...e, offset: 1 })
    }
    await moveSelection($, e.by < 0 ? -1 : 1)
    return next({ ...e, offset: 1 })
  }).catch(($, e, next) => next(e))

  // The ring stops on the verbs and the comment field only, so ←→ walk them.
  // Inside the comment field ↑/↓ walk the ring too (AbovePromptInput binds
  // them), so a move off the open field onto anything that is not a verb is
  // sent to ✎ instead of refused: refusing left the ring stranded off the verbs.
  // Another element is redirected in the move itself. Claude Code's own stop on
  // the pane (no element) cannot be: the engine refuses a redirect of a move
  // that named none (#60). That move goes on as it is; the comment is finished
  // and focus sent to ✎ after it.
  on('ui.focus', { component: 'Pane', requestId: PANE }, async ($, e, next) => {
    observe(`pane focus → ${e.element ?? '(none)'} by ${e.origin.kind}`)
    const isField = e.element?.startsWith(COMMENT_PREFIX) ?? false
    const isVerb = e.element?.startsWith('verb-') ?? false
    const wasField = (await read($, isCommenting)) && !isField
    const isEngineStop = e.element === undefined
    const target = !isField && !isVerb && wasField && !isEngineStop ? 'verb-comment' : e.element
    const isStop = target === undefined || target.startsWith('verb-') || isField
    if (!isStop) return { deny: 'synaptik: not a stop' }
    const result = await next(target === e.element ? e : { ...e, element: target })
    // Finish the comment only once the ring has left the field: removing the
    // field while it still holds the ring loses the move, and ←→ with it.
    if (!result.deny && !isField) {
      // Not awaited: a focus move from inside this hook would wait on the move
      // it is part of.
      if (wasField && isEngineStop) void leaveComment($)
      else await finishComment($)
    }
    if (!result.deny) {
      await update($, focusedVerb, () => target ?? '')
    }
    // The navigator taking the keyboard — by the entry key, its tab or a click —
    // raises this with origin 'plugin' (its autoFocus). Re-propose then: the
    // prompt box keeps the last suggestion proposed, and another mod may have
    // replaced ours meanwhile (issue #12).
    if (!result.deny && e.origin.kind === 'plugin' && target === VERBS[0].key) {
      isNavigatorFocused = true
      void suggestTray($)
    }
    return result
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e, next) => {
    if (e.surface !== 'terminal') return next(e)
    // Fullscreen has no navigator (D41). A pane opened before the mod knew it was
    // fullscreen (at session start) closes on its first drawing.
    if (e.viewport?.isFullscreen) {
      isFullscreen = true
      closePaneForFullscreen($)
      return next(e)
    }
    const { Box, Text, Button, Input, Markdown } = $.ui.resolve(e)

    const blocks = segment(await read($, lastText)).filter(s => s.isBlock)
    const sel = await read($, selected)
    const marked = await read($, marks)
    const seed = await read($, commentSeed)
    const seq = await read($, commentSeq)
    const commented = (await read($, comments)) as Record<number, string>
    const isTyping = await read($, isCommenting)
    const working = await read($, isWorking)

    // No reply yet (a new session; the first reply not finished): one line, no
    // counter and no keys — never "Block 1 of 0" (#73). A turn under way still
    // draws "Waiting for the reply" below.
    if (blocks.length === 0 && !working) {
      isNavigatorFocused = false
      return EmptyView({ Box, Text })
    }

    if (e.props.isFocused !== isNavigatorFocused) {
      isNavigatorFocused = e.props.isFocused
      // Re-propose on leaving. Entering is handled by ui.focus: a pane hidden
      // behind another mod's tab is not redrawn, so this flag can miss a
      // round trip through another pane.
      if (!isNavigatorFocused) void suggestTray($)
      $.ui.invalidate('ui.render')
    }
    const rows = Math.max(6, e.props.scroll.bodyRows)
    const counts = glyphCounts(marked)
    const heading = working
      ? 'Waiting for the reply...'
      : counts
        ? `Your notes · ${counts}`
        : 'Nothing marked yet'
    // The navigator's actions, for the views (views/navigator.tsx).
    const actions: NavigatorActions = {
      up: () => moveSelection($, -1),
      verb: key => runVerb($, key),
      end: async () => {
        // q, as Esc: the keyboard leaves the pane. A mod cannot move it, so the
        // actions are drawn anew and the one holding it disappears.
        await finishComment($)
        paneGeneration += 1
        observe(`pane q: actions redrawn as generation ${paneGeneration}`)
        $.ui.invalidate('ui.render')
      },
    }
    // The comment field — visible: only the field knows where its cursor is (its
    // events carry the text, never the cursor, and ←/→ raise none).
    // Several lines (#16): ⏎ stages, Shift+⏎ or a backslash before ⏎ starts a
    // new line. It grows with its lines up to FIELD_MAX_ROWS, then scrolls with
    // its cursor; the block above gives up the rows.
    // At least two rows: a one-row Input is Claude Code's single-line field, where
    // ⏎ always submits.
    const fieldRows = isTyping ? Math.max(2, Math.min(FIELD_MAX_ROWS, (commented[sel] ?? seed).split('\n').length)) : 1
    const field = (
      <Input
        key={commentKey(seq)}
        placeholder="comment"
        submitLabel={COMMENT_HINT}
        rows={fieldRows}
        value={seed}
        onInput={async value => {
          const before = (await read($, comments))[sel] ?? ''
          // Backspace on an already empty line, if the surface reports it.
          if (value === '' && before === '') return cancelComment($, sel)
          await writeTray($, tray => draftComment(tray, sel, value))
        }}
        onSubmit={async value => {
          await writeTray($, tray => draftComment(tray, sel, value))
          // Moving focus off the field finishes the comment (ui.focus):
          // staged with text, dropped when empty.
          await leaveComment($)
        }}
      />
    )

    // Classic (#31): the pane sits above the prompt — the one surface that
    // stays current there; fullscreen has none (D41). Show the selected
    // block itself, in full, with its neighbours, menu and comment.
    if (!working) {
      const all = segment(await read($, lastText))
      let crumb = ''
      let k = -1
      for (const seg of all) {
        if (!seg.isBlock) crumb = seg.text.replace(/^#+\s*/, '')
        else if (++k === sel) break
      }
      const width = Math.max(10, e.props.bodyColumns - 2)
      const textRows = Math.max(1, rows - 6 - (fieldRows - 1))
      blockTextRows = textRows
      const current = blocks[sel]
      const estimated = drawnRows(current?.text ?? '', width)
      blockOffset = Math.min(blockOffset, Math.max(0, estimated - textRows))
      const prev = blocks[sel - 1]
      const nextBlock = blocks[sel + 1]
      const mark = marked[sel]
      return ClassicView(
        { Box, Text, Button, Markdown },
        {
          rows,
          heading,
          crumb,
          barHeights: minimap(blocks.map(b => b.text.length), Math.max(blocks.length, rows - 2)),
          // One truncated line each; clipped, as only its start shows.
          previous: prev ? clip(quote(prev.text, 10_000), 500) : undefined,
          next: nextBlock ? clip(quote(nextBlock.text, 10_000), 500) : undefined,
          text: current?.text ?? '',
          glyph: mark ? GLYPH[mark] : undefined,
          // The block takes the rows it needs; spare rows are split between
          // after the header and before the footer, so the menu sits right
          // under it.
          blockRows: Math.max(1, Math.min(estimated, textRows)),
          blockOffset,
          comment: commented[sel] && mark === 'comment' ? commented[sel] : undefined,
          counter: blockCounter(sel, blocks.length),
          canReadOn: estimated > textRows + blockOffset || blockOffset > 0,
          generation: paneGeneration,
        },
        actions,
        isTyping ? field : undefined,
      )
    }

    return EmptyView({ Box, Text }, 'Waiting for the reply...')
  }).catch(($, e, next) => next(e))

  // --- The band: read-only. Says what you can do now, never names a component.
  //
  // The band is shared by every mod: a hook that answers without next(e) hides
  // every mod beneath it. Synaptik draws whatever the chain beneath returns and
  // adds its lines below it, last, just above the prompt — during a review too,
  // so another mod's buttons stay in the band's ring (#171): `ctrl+x tab` is the
  // band's, not Synaptik's.

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    // Which transcript is on screen, for drawing a thread's agent view (D52).
    if (e.props.view.agentId !== viewedAgent) {
      viewedAgent = e.props.view.agentId
      $.ui.invalidate('ui.render')
    }
    if (!(await read($, isOn)) || e.props.hasSurvey || e.surface !== 'terminal') return next(e)
    // An agent's transcript in view: the reply Synaptik holds isn't on screen,
    // and the prompt box talks to that agent, so a review running ends. A
    // thread's agent gets the thread's controls: back to the reply, and the
    // include switch once it has answered (#270).
    if (e.props.view.agentId) {
      if (holder) releaseReview($)
      const inView = await viewedThread($)
      if (!inView) return next(e)
      const { Box, Text, Button } = $.ui.resolve(e)
      const { threadId, thread } = inView
      const key = thread.key
      return ThreadBandView(
        { Box, Text, Button },
        {
          beneath: await next(e),
          columns: e.props.bodyColumns,
          label: agentLabel(thread.anchor, key),
          hasSwitch: hasAnswer(thread),
          included: thread.included,
          note: summarizing.has(threadId) ? 'writing…' : undefined,
        },
        {
          back: () => $.ui.view({}).then(r => observe(`thread ${key} back: ${JSON.stringify(r)}`), (err: unknown) => observe(`thread ${key} back failed: ${String(err)}`)),
          toggle: () => toggleInclude($, threadId).catch(err => observe(`thread ${key} include failed: ${String(err)}`)),
        },
      )
    }
    if (e.props.isWorking) return next(e)
    const target = await read($, lastText)
    if (!target) return next(e)

    if (e.viewport?.isFullscreen) isFullscreen = true
    const { Box, Text, Button } = $.ui.resolve(e)
    const blocks = segment(target).filter(s => s.isBlock)
    const sel = await read($, selected)
    const isShown = await read($, isPaneShown)
    const reviewing = isNavigatorFocused
    const key = ENTRY_CHORD
    const everyThread = await read($, threads)
    const allThreads = threadsByKey(everyThread)
    const selectedKey = held.review.line === undefined ? String(sel) : lineKey(sel, held.review.line)
    const offerKey = !isFullscreen ? undefined : offered !== undefined && hasThread(allThreads, offered) ? offered : allThreads[selectedKey]?.agentId ? selectedKey : undefined
    bandOffer = offerKey
    // Threads on earlier replies count with the others (#194).
    const counted = glyphCounts(await read($, marks), includedCount(everyThread))
    const staged = summarizing.size > 0 ? [counted, `${THREAD_GLYPH} summarising…`].filter(Boolean).join(' · ') : counted
    const compiled = await compile($)
    const box = await $.prompt.read()

    // Under a "Synaptik" header, each line led by ⎿ as Claude Code nests its own
    // output, so with several mods in the band it is clear which lines are ours.
    // The last line, just above the prompt: what the keys do right now.
    // Inside a code block, and on one: its lines, and the key that steps in.
    const stepCounts = partCounts(await read($, lastText))
    const partName = partsOf(blocks[sel]?.text ?? '')?.kind === 'table' ? 'Row' : 'Line'
    const lineOf = held.review.line === undefined ? '' : `${partName} ${held.review.line + 1} of ${stepCounts[String(sel)] ?? 1}`
    const stepIn = stepCounts[String(sel)] ? ' · s step in' : ''
    const fullscreenAction =
      holder === 'band'
        ? lineOf
          ? `${lineOf} · j/k ${partName.toLowerCase()}s · ←→ actions · ⏎ apply · ⌫ unmark · q step out`
          : `${blockCounter(sel, blocks.length)} · j/k blocks · ←→ actions · ⏎ apply · ⌫ unmark${stepIn} · q done`
        : holder
          ? lineOf
            ? `${lineOf} · ↑↓ ${partName.toLowerCase()}s · ←→ actions · ⏎ apply · ⌫ unmark · q step out`
            : `${blockCounter(sel, blocks.length)} · ↑↓ blocks · ←→ actions · ⏎ apply · ⌫ unmark${stepIn} · q done`
          : `${key} to ${staged ? 'continue reviewing' : 'review the reply'}`
    const action = isFullscreen
      ? fullscreenAction
      : reviewing
        ? `${blockCounter(sel, blocks.length)} · ↑↓ blocks · tab/⇧tab actions · ⏎ apply · esc done`
        : `${key} to ${staged ? 'continue reviewing' : 'review the reply'}`
    const boxText = box.text.trim()
    // Taken: the box holds exactly the suggestion. Edited: it holds something
    // else (what to say then is an open decision; for now, the warning).
    const isTaken = boxText !== '' && boxText === compiled.trim()
    const isTyping = boxText !== '' && !isTaken
    const beneath = await next(e)
    bandRequestId = e.requestId
    // Fullscreen: the hint line is a Client, outside a review cycling between the
    // two ways in; a click on it starts the review and hands it the raw keys, so
    // ↑/↓ move between blocks (client/hint.tsx). It stays drawn during the review,
    // showing the legend: removing it would take the keyboard with it.
    const what = staged ? 'continue reviewing' : 'review the reply'
    const messages = holder ? [fullscreenAction] : [`${key} to ${what}`, `click here to ${what}`]
    const hint =
      isFullscreen && !isHintFaulted
        ? h('Client', {
            key: generational('band-hint', bandGeneration),
            module: './client/hint.tsx',
            props: { messages, everyMs: HINT_EVERY_MS },
          })
        : undefined
    const band = BandView(
      { Box, Text, Button },
      {
        beneath,
        columns: e.props.bodyColumns,
        staged,
        // During a review ⏎ applies an action: nothing to say about the prompt.
        stagedAs:
          holder || reviewing
            ? 'reviewing'
            : isTyping
              ? 'typed'
              : isTaken
                ? 'taken'
                : isSuggested && boxText === ''
                  ? 'suggested'
                  : 'plain',
        action,
        // The navigator not on screen (narrow terminal, or closed): the band
        // offers the press that opens it instead of the action line.
        isNavigatorShown: isShown || reviewing || isFullscreen,
        ...(hint ? { actionElement: hint } : {}),
        entryKey: key,
        // The selected block's thread, or line's or row's, or the one a discuss
        // from the reply just started: the band offers it (D52). Only the
        // latter takes the keyboard.
        ...(offerKey !== undefined ? { offer: offerLabel(Object.values(allThreads).filter(t => t.agentId).length), isOfferFocused: offerKey === offered } : {}),
      },
      () => openPane($),
      // Returned, not voided: the view counts as answering the person's press
      // only while the press's handler is still running.
      () => openOffered($).catch(err => observe(`thread offer failed: ${String(err)}`)),
    )
    if (!isFullscreen) return band
    // Fullscreen's keyboard path (D41): the actions and j / k as the band's own
    // controls, and a comment opened from here typed in the band.
    const { Input } = $.ui.resolve(e)
    const open = holder === 'band' ? held.review.editing : undefined
    return BandKeysView(
      { Box, Button, Input },
      band,
      {
        generation: bandGeneration,
        hasControls: !isBandLettingGo,
        hasHotkeys: holder === 'band',
        ...(open ? { comment: { key: `${BAND_COMMENT_PREFIX}${bandCommentSeq}`, text: open.text } } : {}),
      },
      {
        move: by => bandMove($, by),
        step: () => steer($, { key: 's' }, 'band'),
        end: () => (held.review.line !== undefined ? steer($, { key: 'q' }, 'band') : releaseReview($)),
        verb: n => bandVerb($, n),
        type: text => bandComment($, text, false),
        submit: text => bandComment($, text, true),
      },
    )
  }).catch(($, e, next) => next(e))
}
