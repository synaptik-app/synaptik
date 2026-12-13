# The Claude Code mods API

What Synaptik relies on from the mods API, the limits found, and what is still
open. **The installed version's types are the authority**
(`.claude-plugin/types/claude-code/index.d.ts`, written when a session loads the
mod) — over this file and over the published docs, which lag.

Requires Claude Code **v2.1.340+**, in the terminal (D40): the version CI tests on (D36). An older Claude Code installs an earlier release. `Raster` and `Image`
are terminal-only and unused; the mod draws with `Box`, `Text`, `Button`,
`Input` and `Markdown`.

---

## Hooks and calls in use

**Hooks:** the complete list. Synaptik changes nothing beyond what each line says,
and every hook falls back to Claude Code's own behaviour on an error. No tool
hooks (P3).

| Hook | What it does |
|---|---|
| `session.start` | registers `/synaptik`, and picks up the last reply |
| `session.end` | after `/resume` or `/clear`, picks up the reply of the session that follows |
| `command.run` | answers `/synaptik` only; other commands aren't touched |
| `turn.start`, `turn.complete` | stops marking during a turn, and picks up the new reply after it; a thread's agent's `turn.complete` (`agentId`) keeps its turn's text for the thread and starts the request for its summary and verdict (`$.model.complete({ from })`), which runs apart from the hook: the event passes on at once (D52) |
| `session.append` | keeps what the person types in a thread's agent's view for its thread (D52); every row passes on |
| `agent.report` | consumes the reports of any fork Synaptik spawned (by its `provider`), so the main conversation hears nothing of them (D52) |
| `ui.render` | draws the reply while it's under review or carries marks, the band above the prompt, the classic navigator pane, and a thread's agent's view (the block above its ready line, the latest reply's summary under it). It also notes which turn row is the newest, without changing it. |
| `ui.message` | receives clicks and keys from its own elements |
| `ui.focus`, `ui.scroll`, `ui.close` | tracks focus in the band and the navigator, moves between blocks, and notices the navigator closing. It refuses focus only on its own hidden keys. |
| `ui.key` | takes Backspace in the band while a review started there holds it, to unmark the selected block (#268); every other key, and Backspace in the band's comment field, goes on. |
| `prompt.edit` | colours the ✓ ✗ ✎ glyphs in the box, proposes the suggestion again when you empty it, and moves a paste into a comment you have open. Typing there ends a review. |
| `prompt.change` | proposes the suggestion again after a clear, an undo or a recalled entry, and puts the whole review in the box when you take the shortened one |

`ui.render` draws on `AssistantMessage` (the reply, and in a thread's agent's
view its ready line with the block above it, and its latest reply with the
summary under it), `AbovePrompt` (the band), `Pane`
(the classic navigator), `TurnDuration` (to reveal the end of a tall reply) and
`AgentRow` (a thread's agent's label).

**Calls:**

| Call | For |
|---|---|
| `$.prompt.suggest` | the compiled prompt, as a suggestion in the empty box (D30) |
| `$.prompt.fill` | the full text, when a shortened suggestion is taken (D30) |
| `$.prompt.read` | whether the box holds text, for the discard warning (D24) |
| `$.session.messages`, `$.session.id` | the last reply, on start, resume and clear |
| `$.agent.spawn`, `$.agent.list` | a thread's agent, whether it is still listed, and a new one when Claude Code dropped it (D52) |
| `$.ui.view` | switching to a thread's agent's view, and back, on the person's press (D52) |
| `$.model.complete({ from })` | a thread's summary on switch-on, after its agent's conversation (D52) |
| `$.ui.open`, `$.ui.close`, `$.ui.focus` | the classic navigator pane, and focus in the band |
| `$.ui.scroll` | bringing the reply into view, from the person's own keys |
| `$.ui.invalidate` | redrawing the reply, band and panes after a change |
| `$.ui.resolve` | the engine's own drawing, wrapped whole |
| `$.ui.toast` | short notices |
| `$.command.register` | `/synaptik` (D39) |
| `$.state` | the tray and review state, threads included, typed in `types/index.d.ts` |
| `$.clock.sleep` | the band hint's timer |

**Security note (relevant to corporate use):** mods are not sandboxed and run
with the user's full permissions. Administrators can set `allowManagedModsOnly`
to block user-installed mods.

---

## Known limits

| | |
|---|---|
| Hook execution | 10 s (time inside a mods API call does not count) |
| `Markdown` / `Text` text | Any length per element (before Claude Code 2.1.304, 10,000 characters). One drawing holds 100,000 characters in all: a reply piece over 90,000 is left to Claude Code and reviewed from the navigator (`MAX_DRAWN`). The test kit doesn't enforce that bound, so the terminal's behaviour past it is unverified ⚠️ |
| `$.store` | 4 MiB of JSON, shared machine-wide |
| `ui.render` redraws | throttled to ~10–30/s, coalesced |
| Render hooks | may not write `$.state`; may call `$.ui.invalidate` |
| Docked pane | ~23 columns in practice; a request for 4 was not honoured |
| Unasked `$.ui.open` | waits undrawn below 144 columns (110 once opened by the person) |
| Module reload | closes the mod's panes (`ui.close`, origin `unload`) |
| A paste of 4 lines or more | Claude Code keeps it aside, with a `[Pasted text #N +M lines]` reference in the prompt box; its text never reaches a hook, so it can't be moved into a comment. Claude Code's own behaviour, not a bug |
| `onScreen` | fullscreen only; per reply piece, not per element |
| `$.ui.view({ agentId })` | only from the person's own input: a press in the band or a pane, a command. A press in the reply is not theirs, a block's `Client` and a plain transcript `Button` alike (`not person-initiated`, 2.1.337, #272). An ended agent opens until Claude Code drops it, after a while: `no agent under that id` |
| `agent.report` | `{ consumed }` keeps an agent's report from its parent: no notice, no turn, no dropped prompt (2.1.337, #272) |
| A press's handler and `$.ui.view` | the view counts as answering the press only while the press's handler runs: a handler that returns its promise keeps it; one that voids it, and returns at once, gets `not person-initiated` (2.1.340, #272) |
| An ended agent | leaves `$.agent.list()`, yet `$.ui.view` still opens it until Claude Code drops it (`no agent under that id`); after a resume the old ones are listed in `/tasks` as "cannot be opened" (2.1.340, #272) |
| A dead agent, from the reply | `$.ui.view` from a press in the reply answers `not person-initiated` before it checks the agent; a stopped agent that `/tasks` shows as "cannot be opened" still has a readable transcript (`$.session.messages({ agentId })`). So nothing from the reply tells it from an ended one; only the view, asked on a band press, does (2.1.340, #194) |
| A click on a band Button | focuses it (`ui.focus`) before it presses it: a redraw in between that moves the Button loses the press, as a click on `▸ back to discussion` did until the focus left the band as drawn (2.1.340, #194) |
| A fork's view | opens on its newest rows the first time; reopened, it shows the main conversation's history above them. `$.ui.scroll({ to: { requestId } })` from the press brings a row back into view (2.1.340, #272) |
| `Progress` outside a pane | under a reply it draws its label and "running" as plain text, with no spinner (2.1.340, #269) |
| `prompt.submit` in an agent's view | not raised for a prompt typed there: only the main prompt box's prompts are (2.1.340, #272). Nothing can be added to what the person sends an agent |
| `$.model.complete({ from: { agentId } })` | one request after that agent's conversation, from its cache, no tool, nothing in its view: 1.3–2.0 s, ~47k tokens read and a few hundred written per call (2.1.340, #272). Refused for an agent past the 16 that answered last or silent since a compaction (types) |
| A thread agent's cache after a break | after 13 min idle, with the main chat in use meanwhile, its next turn read the shared prefix (~43k) from the cache and wrote only its own part (~5k) (2.1.340, #272) |
| A fork agent before the main conversation's first turn | starts and answers, on a fresh or resumed session (2.1.337, #272), where `$.model.fork` answers `nothing-to-fork` |
| `$.model.fork` | resolves once, with the reply's `text` and `usage`: no partial text or thinking along the way (2.1.330 types); since 2.1.337 a `signal` cuts it, answering `aborted` (#267) |
| Plugins' input after a Stop | refused until the person sends input: `the session was stopped and nobody has sent input since`. A Stop is Esc or Ctrl+C on a turn, or Ctrl+C at an idle prompt (`session.stop`); a thread's message doesn't clear it, being the mod's, not the session's. Claude Code's engine rule, behind the `tengu_plugin_input_refusal` flag, on by default (2.1.328, read from the binary). Seen on `$.agent.spawn` (#237); it holds plugins' input in general, so likely `$.session.send` too |
| The session's permission mode | no call reads it. Claude Code's settings hooks carry it (`permission_mode` on `classic.UserPromptSubmit`, `classic.Stop`, …), so a mod knows it as of the last prompt or turn end; `classic.SessionStart` comes before a mod listens. Shift+Tab raises no event: only the prompt's hint line (`PromptHint`) is drawn again, its text showing `shift+tab to cycle` outside the default mode and nothing of which mode (2.1.328, #225) |
| Ctrl+C and Ctrl+D | the engine's alone: a `Button` whose `action` is `app:interrupt` (or `app:exit`) is refused, `its key cannot be rebound`, so a mod can't take them, in a pane or anywhere (2.1.328, #240) |
| An `Input` drawn again under a new key | doesn't take the keyboard: `autoFocus` applies only when its site takes it, so a hook moves the focus to it (`$.ui.focus`) |
| A thread's agent | its first `turn.start` comes before `spawn` returns its id; a finished one keeps its row, undrawn, until the engine drops its task |
| `$.session.messages()` | the newest 4,096 entries; `{ last }` fewer, and a ranged read can be refused (`SessionMessagesDeny`), which falls back to the plain read |
| `autoFocus` | accepts only `true`, so focus is managed per render rather than by flipping a prop off |

---

## Answered questions

Answered by the spike on 2026-10-15, against the installed types, unless dated.

| # | Question | Answer |
|---|---|---|
| Q3 | Does `ui.press` see raw arrow keys? | **No.** Keys reach a mod only through a linear focus ring, or a `Client` that was clicked; ↑/↓ apart from ←/→ needs a pane's scroll (D20, D31). |
| Q6 | `$.model.fork` signature and context | One tool-less question over the session's own transcript, same model and system prompt, cached. Forks run in parallel; a thread costs about its own text (2.1.309, D45; D14 and D45 since superseded by D52). |
| Q8 | The hook framework in depth | `on(event, matcher, hook)`, `.catch` for fail-to-vanilla, render hooks may not write state but may `$.ui.invalidate`, `$.state` contracts in `types/`. Chain order among mods follows load order (tested, D33). |
| Q10 | Can the `AssistantMessage` hook match Claude Code's markdown? | **Yes.** Compared on and off construct by construct (lists, nesting, table, code, blockquote): identical once the mod draws no column of its own and keeps the top margin. A `Box` background around `Markdown` paints behind the text. |
| Q11 | Is `prompt.suggest` a separate layer beside typed text? | **No** — it shows only in an empty box. Turned out not to matter (D30). |
| Q12 | Do mouse clicks work in the terminal? | **Yes**, on `Button`s and `Client`s drawn in a reply, in the fullscreen terminal. |
| — | Can Synaptik run a thread's tasks in a subagent and keep it out of the main conversation? (2.1.328, #158) | **Yes.** A fork spawned by a mod answers with its own `turn.complete` and hands nothing back. `$.session.send` reaches a running agent at its next tool call and resumes a finished one. After a resume, its notices come as prompts; reworded in `session.append` and dropped in `prompt.submit`, they leave no turn and no row. A rewrite of `AssistantMessage`'s text holds in the agent's view (D51). |

The full list, with the questions not numbered here, is the spike checklist
below.

---

## Spike findings — open items

Recorded 2026-10-15 from the spike (`spike/rendering`). Numbered for reference;
the numbers are not decision numbers.

### Design decisions to make

1. **Navigation model — decided: A, a pane in both renderers** (#19, D20). Classic
   design settled (#31); fullscreen design to finish (#39).
2. **The pane is shared space.** With other mods, panes become tabs; check how
   the navigator reads as one tab among several.
3. **Navigator not on screen** (narrow terminal, closed, after a reload): the band
   offers `ctrl+s, then ⏎`. Edge case, design deferred; below 110 columns the
   pane opens inline, where a vertical map does not fit.
4. **Surfaces where `$.prompt.suggest` always returns `isShown: false`** (from the
   published docs; surface unconfirmed). Needs a fallback — `s` to send, or a
   copy into the box — and the band should switch to it automatically.
5. **Placeholder wording** for an emptied suggestion, and the band wording overall
   ("respond in place"), are provisional.
6. **What the band says once a taken suggestion is edited.** Today: the discard
   warning, which is no longer accurate. Escalated.
7. **Whether to veto Claude Code's own suggestions** (a `prompt.suggest` hook
   answering `{ isShown: false }`) while feedback is staged. Would be interference
   with Claude Code's behaviour — decide deliberately. Seen in use 2026-10-17: a
   one-line suggestion stood where the multi-line compiled prompt was expected,
   most likely Claude Code's own after-turn suggestion replacing ours.

### Limits found

8. **The docked pane is ~23 columns**; a request for 4 was not honoured, and no
   way to go narrower was found. **Kept pane sizes are global**: Claude Code keeps
   one dock width and one inline height for all mods' panes, across sessions
   (`pluginPanes.dockColumns` / `inlineRows` in `~/.claude.json`), set by any
   resize; they override a mod's request. Clearing those keys resets them.
9. **The transcript scrolls to whole rows, never to a block**:
   `$.ui.scroll({ to: { key } })` does not find elements inside a transcript
   message, and a reply taller than the window always lands on its top. Worked
   around 2026-10-17: review starts on the last block; the reply's top is
   revealed on entering the first third, its end on entering the last third (by
   scrolling the turn-duration row after it to the window's bottom); the middle
   is scrolled by hand.
10. **Key bindings cannot ship with the mod** (D32). Candidate: `/synaptik
    configure` — settled by D38.
11. **Engine-written rows are recognised by text** (`No response requested.`).
12. **A reply split around tool calls** arrives as several `AssistantMessage`
    pieces, and the transcript holds them as separate messages. Adopting only the
    last message left text before a tool call unmarkable (confirmed 2026-10-17).
    **Fixed 2026-10-17:** the spike adopts the whole turn — every assistant row
    with text since the last prompt, tool results skipped (`src/spike-turn.ts`,
    tested) — and numbers blocks across its pieces. Phase 1 keeps both.
13. **The mod cannot see how Claude Code wraps Markdown**, so nothing it draws can
    be guaranteed to line up with the reply's on-screen lines. Nor can it adjust
    Claude Code's drawing: a render hook's `next(e)` returns an **opaque handle**
    (`{ type: 'engine', ref }`), to place or wrap whole, never to edit. Changing
    part of a reply means redrawing all of it, Claude Code's frame (left margin,
    `⏺` bullet) included — copied by the mod, so it can drift if Claude Code
    changes it. Upstream request: #23.
14. **Esc raises no `ui.focus`**; the navigator's own `isFocused` prop is the
    reliable signal. **An `Input` keeps typed text** across redraws under the
    same key and value — each opening needs a fresh key.

### To test

15. **Coexistence with other mods** — tested 2026-10-17 with the bench's
    `neighbour-mod` (#12). Panes: tabs, both work. **Band:** now composed with
    `next(e)` outside review, alone while reviewing; Synaptik's lines sit under a
    `Synaptik ·` header. An engine node under a `Box` with `width` is refused
    (undocumented). Another mod's band button adds a stop before the navigator for
    the entry key. **Reply: one mod redraws it** — whichever is higher in the chain
    wins; a mod beneath Synaptik keeps its drawing only on replies Synaptik passes
    through. **Suggestion:** the last proposed wins; Synaptik re-proposes when the
    navigator takes the keyboard (its `ui.focus` with origin `plugin` — the
    pane's own redraws miss a round trip through another mod's tab, since a
    hidden pane is not redrawn) and when it is left. **Chain order follows
    `--plugin-dir` order**; a greedy mod above Synaptik takes its in-place view
    but not the navigator. Decisions in D33.
16. **Following terminal scrolling — dropped for now** (2026-10-15). Estimating
    on-screen blocks from `onScreen` was never steady. If it returns: an honest
    coarse indicator (reply above / below / in view, or a thumb from
    `first`/`last`/`of`), a navigator that scrolls with the terminal, or the
    upstream request below. **Superseded by D37** (2026-10-20): measured again,
    the estimate was exact and `onScreen` updates per wheel tick, but following
    the scrolling was decided against. The tall-reply middle is #64.
17. **`$.fs.read` on 2.1.301** (D49, #208). It's in the types from 2.1.311, and
    the #155 spike read a plan file with it on 2.1.325. **Moot** (2026-11-19):
    the oldest supported version is the one CI tests on (D36).

### Extension points noted

- **Navigation inside tables** — rows, possibly cells, as blocks of their own. Rows
  done by stepping in (D44); cells not.

### To ask upstream

- Plugin-declared actions with default chords, as `userConfig` declares options
  (removes D32's gap).
- `$.ui.scroll` to an element inside a transcript message, by key.
- A way for a plugin to withdraw its own prompt suggestion.
- `onScreen`, or a row measurement, per element rather than per message.
- A narrower floor for a docked pane, or a reason it is ~23 columns.
- A flag on `SessionMessage` for engine-written rows.

---

## 15. Spike checklist

Answered by the spike on Claude Code 2.1.287 (macOS, fullscreen terminal).

- [x] **Markdown fidelity.** Compared on and off on a reply with a numbered
      list, nested items, a table, a code block and a blockquote (2026-10-17):
      identical, numbering kept (`1. 2. 3.`). The only differences were the
      mod's own column and a lost top margin, both fixed.
- [x] **Background behind block text.** `Box` takes `backgroundColor`;
      `Markdown` does not. A 1-cell `Box` with a background beside the block
      stretches to its height — the accent bar.
- [x] **Raw arrow keys.** No. `ui.press` fires only for `Button`s; keys reach a
      mod only through a focus ring (band, panes), which is linear. ↑/↓ apart
      from ←/→ needs a pane's scroll (§10).
- [x] **Mouse.** Buttons drawn in a reply are clickable in the fullscreen
      terminal.
- [x] **`$.prompt.read()`** returns the box's text and cursor.
- [x] **`$.model.fork`** — from the types: one tool-less question over the
      session's transcript, cached; concurrency unknown. Not exercised. ⚠️
- [x] **Entry key.** `abovePrompt:focus` (`ctrl+x tab` by default); a person can
      bind a single chord. Tested on macOS only; Linux unchecked. ⚠️
- [ ] **What the person types in an agent's view** reaches `session.append` on
      the agent's row with `origin.kind` `composer` (or `bridge`), by the types;
      the stored rows say `human`. Not exercised: the testbench `agents` test,
      step 9, checks it (D51). ⚠️
- [x] **Sibling `src/` imports** resolve from a hooks module inside the plugin
      root.
- [x] **`claude plugin test`** runs `src/*.test.ts` with no session and no mock
      `$`.

Found along the way, not on the original list:

- `AssistantMessage` fires per text block of a reply, not per reply.
- Esc raises no `ui.focus`; a pane's `isFocused` prop is the reliable signal.
- An `Input` keeps typed text across redraws under the same key and value.
- `$.prompt.suggest` shows multi-line text; its first cell sits under the
  cursor; it cannot be withdrawn.
- `$.ui.scroll` cannot target a transcript element by key.
- Resuming appends a synthetic `No response requested.` assistant row.

Read the types Claude Code writes for your build —
`.claude-plugin/types/claude-code/index.d.ts` after loading any mod with
`--plugin-dir`. **Trust those over the published docs.**
