# Threads

## 8. Threads

A thread is a side conversation about one block, or about one code line or table
row in it, held **in an agent of its own** (D52): a fork subagent with the main
conversation, its tools and the session's permission mode. The person talks to it
in its view, with Claude Code's prompt box. **It never touches the main
conversation**: nothing from it reaches there except its summary, when included,
compiled into the suggestion and sent by the person (D3, D30).

- One agent per block, and one per line or row stepped into (D46): discussing
  one that has a thread opens its agent, never a second.
- A block's thread shows `❝` in the margin while it is in the review. Switched
  off, it shows nothing, as a cleared comment shows no `✎`. A mark switches it
  off, and switching it on clears the mark (`01-review-model.md`).
- **Stepped into a code block or table** (`s`, `03-navigation.md`), discuss
  starts a thread on the selected line or row, its own and apart from the
  block's. The line's margin shows `❝`, the block's `✸`.
- Fullscreen only: the band is the way in (D41). The classic renderer has no
  threads; its `d` says so.

### Opening a thread

Only the person's own press may switch the view to an agent (`$.ui.view`), and a
press in the reply isn't theirs (spec 08).

| From | What happens |
|---|---|
| The band's discuss (`ctrl+x tab`, then `d` or ⏎ on `❝ discuss`) | The block's agent starts, or its existing one is found, and the view switches to it |
| The reply (`d`, or a click on `❝ discuss`) | The agent starts, or is found, and the band offers `▸ open its thread` with the keyboard on it; `ctrl+x tab` and ⏎ opens it |
| The band, the selected block, line or row having a thread | The band offers `▸ open its thread`, without the keyboard: `ctrl+x tab` still starts the review, and ← from its first action, or a click, reaches the offer |
| Claude Code's agent list, or `/tasks` | Claude Code's own: a thread's agent is listed as any agent is, ended ones under Completed |

With several threads, the offer has a count: `▸ open its thread · 3 threads`.
The others are reached by selecting their block (marked `❝`), from the agent
list, or from `/tasks`.

**The view lands on the thread's newest row**, its latest answer, scrolled there
once drawn: reopened, a fork's view would otherwise show the main
conversation's history above it.

**Its label** is the agent's `description`, shown in the agent list and
`/tasks`: the block, line or row, and its first words: `❝ block 2 · Retry the
request when the...`, `❝ block 4 line 2 · const b = 2`, `❝ block 5 row 2 ·
Postgres · medium · full`. Blocks are counted from 1.

**An ended agent is kept**: it leaves `$.agent.list()`, but its view opens, so
the thread goes on with it. **One Claude Code dropped** (`no agent under that
id`), or that a resume left behind ("cannot be opened"), is replaced: opening
its thread starts a new agent for the same block, its prompt carrying the thread
so far, which Synaptik keeps (below).

### In the agent's view

```
⏺ fork(❝ block 2 · Use Redis for the session…)            Claude Code's header for the agent: its prompt, as sent
⑂ The person is reviewing your last reply…

  Use Redis for the session cache, keyed by…              the block, dim, drawn above the agent's ready line

⏺ Ready to discuss this block.                             its first answer, the ready line

❯ why not memcached?                                       the person, in Claude Code's prompt box

⏺ Memcached has no persistence, so a restart drops…        the agent's answer, as it wrote it

  │ Actions: Add a 5-minute TTL to each entry.             the latest reply's summary, as a quote, dim
  │ Decisions: Keep Redis; memcached loses sessions.

Synaptik ❝ block 2 · Use Redis for the session…           the band, while this view is open
⎿  [ ◂ back ] [ ✓ include in review ]
```

**The block** is drawn dim above the agent's ready line, its first answer, as a
thread's anchor: a block laid out for the width, a code line in its fences, a
row as a record (`Option: Redis`, one field a line; an empty header or a cell
past the last is `Column N`, an empty cell left out, an empty row `(empty
row)`). The row above, `⑂ …`, is Claude Code's header for the agent, its prompt
as sent, which no mod can redraw. The ready line is kept with the thread, so the
block stays after a mod reload.

**The agent just talks.** Its first prompt carries the block and which part,
and, for an agent replacing a dropped one, the thread so far. It says the agent
is talking with the person, not working on a task to report on: a fork restates
its task and reports what it did, or didn't, change unless told otherwise.
Nothing asks it for a format, and nothing is added to what the person types in
its view (`prompt.submit` isn't raised there). The prompts are in
`src/prompts.ts`.

**Under the latest reply**, after a blank row, dim, in the switch's glyphs:

| The thread | Under its latest reply |
|---|---|
| Included, with a summary | the summary as a quote, `│ ` on each wrapped row |
| Included, its summary empty | `✓ included in the review · nothing to send yet` |
| Not included | `○ not included in the review` |
| Its first summary being asked | `Writing the summary…` |

Older replies show none.

**The band**, while a thread's view is open, holds `◂ back` (`$.ui.view({})`)
and the include switch, under `Synaptik` and the thread's label, after a blank
row. No switch until the thread has answered (#270). Beside it, `writing…`
while a summary is being asked, after a turn or on switch-on.

**Tools and permissions** are the agent's own, under the session's mode: its
permission prompts are Claude Code's, wherever the person is. It may start
subagents of its own.

### Include / exclude

**After each of the agent's turns, Synaptik asks for the summary and a
verdict**, apart from the agent: `$.model.complete({ from: { agentId }, prompt
})`, one request after the agent's own conversation, served from its cache, with
no tool and nothing in its view. The prompt carries the summary rules (below)
and the switch's state, and asks for `<summary>…</summary>` and
`<verdict>include|exclude</verdict>`. It takes a second or two (measured on
2.1.340: 1.3–2.0 s, about 47k tokens read from the cache, a few hundred written).
Meanwhile the band's note says `writing…`. It runs apart from the hook that
hears the turn end, which passes the event on at once, and is cut after 30
seconds (`signal`). One that fails, is cut, or is refused (an agent "past the 16
that answered last", or silent since a compaction), leaves the last summary as
it was.

**The summary is written for its use**: the person's next prompt to the main
conversation, under the block's quote. What the person said in the thread it
should hold comes first, and it covers where the discussion ended up, not how it
got there. It comes in sections, each label once and only when it has
something: `Context:` first, in a line, only when an Action or Decision rests on
something the main conversation never saw (what the agent found, ran or
measured, what the person told it: "Context: I counted the fixtures with wc:
`code.md` is 99 lines, not 120."), never a line saying only what the person
asked about; `Actions:`, one point per change agreed, never several folded into
one, each with its specifics (names, numbers, defaults, the reason), an optional
one its own point marked `(optional)`, and what the agent already did in
`Context:` instead, so it isn't done again; `Decisions:`; and `Open questions:`
only if one is left. A section
with one point keeps it on the label's line; with several, each follows as a
`- ` line. It sticks to what the thread discussed, and may refer to other parts
of the reply. Not what was only explained; no recap, no mention of a thread. A
thread that only explained has an empty summary and `exclude`; switched on
anyway, it gets a `Context:` section of a sentence or two.

**The verdict is the switch's default**, until the person sets the switch; it
never overrides them. Once they set it, the summary's prompt carries its state:
on, every summary sends something; off, it may be empty.

**Switched on with no summary yet**, one is asked at once, the same way.

Included, the summary goes into the compiled prompt in document order under its
block's quote (§9). The mod never decides what matters: the model writes the
summary and suggests the verdict, the person sees both. To change the summary
they ask in the thread ("drop the second point"), and the next reply rewrites
it; or they edit it in the prompt box before sending.

### What reaches the main conversation

**Nothing but the summary.** Each report of a fork Synaptik spawned is consumed
(`agent.report` → `{ consumed }`), known by its `provider`, so it holds whatever
became of its thread: the main conversation gets no notice and starts no turn. Its replies aren't reviewed on their own (D52): its work reaches
the review through the summary.

### State and lifetime

**A thread is Synaptik's; its agent can be replaced.** Each thread is kept in
`$.state`: its block or part, its agent's id, its switch and whether the person
set it, its latest summary and verdict, its agent's ready line, and its
conversation as text (the person's messages and the agent's replies), read from
the agent's turns. A mod reload keeps them; a resume starts without them (#276).
The conversation text is what seeds a new agent when Claude Code has dropped the
old one.

**Before the main conversation's first turn** a thread works, on a fresh or
resumed session alike: the agent forks the conversation as it stands.

**A new reply** discards the review's threads (D24) until #194 says how a thread
outlives its reply; their agents stay in the agent list and `/tasks`.

`/synaptik off`: the band and the view's drawing pass through, and no summary
is asked after a turn. `on` brings it all back, and asks for a summary of the
turns missed.

**Limits:**
- The reply is out of sight while the agent's view is open: `◂ back` is one
  press.
- Ended thread agents stay in `/tasks` for the session; no call removes them.
  After a resume they show there as "cannot be opened", and the threads are
  gone (#276).
- Its own answers aren't reviewed in its view (#277).
- A permission prompt from the agent replaces the prompt box wherever the person
  is, as for any background agent; the band says nothing of it (#253).
