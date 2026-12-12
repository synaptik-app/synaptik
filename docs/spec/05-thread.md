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
| The reply (`d`, or a click on `❝ discuss`) | The agent starts, or is found, and the band offers `▸ back to discussion` with the keyboard on it; `ctrl+x tab` and ⏎ opens it |
| The band, the selected block, line or row having a thread | The band offers `▸ back to discussion`, without the keyboard: `ctrl+x tab` still starts the review, and ← from its first action, or a click, reaches the offer |
| Claude Code's agent list, or `/tasks` | Claude Code's own: a thread's agent is listed as any agent is, ended ones under Completed |

With several threads, the offer has a count: `▸ back to discussion · 3 threads`.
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
id`), or that a resume left behind ("cannot be opened"), is replaced when its
thread is on the reply under review: a new agent for the same block, its prompt
carrying the thread so far, which Synaptik keeps (below). It's told by the view's
refusal, `no agent under that id`, so only a press on the band replaces it: its
discuss, or `▸ back to discussion`. A discuss from the reply offers the thread as it
is: the view is refused there for the press before the agent is checked, and a
stopped agent's transcript still reads, so nothing tells a dead one. A thread on
an earlier reply whose agent was dropped is gone.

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
its task and reports what it did, or didn't, change unless told otherwise. It
is told a summary is written apart from it after each reply, which it can't
see: asked to change the summary, it says briefly that it will follow.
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
no tool and nothing in its view. The prompt carries the summary rules (below),
the summary the person saw last, to start from (no summary is kept in the
agent's conversation, so "drop the last point" needs it), and the switch's state, and asks for `<summary>…</summary>` and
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
got there. Its sections, in this order, each label once:

| Section | When | What |
|---|---|---|
| `Context:` | always | brief and impersonal, with no "I" or "you": what was discussed about the block, not its outcome (that's `Decisions:` and `Actions:`) nor the reasoning, which goes with the point it supports; with nothing settled, what the discussion explained; with any fact the rest rests on that the main conversation never saw ("Discussed whether admins need a longer session TTL; the logs show admin sessions average 40 minutes."); then what was run or changed, briefly: the files, the commands and how each ended ("Ran npm test: passed."), no contents, so it isn't done again. On an earlier reply, also what the block proposed (#194) |
| `Decisions:` | when something was settled that isn't itself something to do | a choice, a rule, a rejection, each with its reason in a few words, the options considered and rejected included, so they aren't suggested again: "Keep Redis, not memcached: memcached loses sessions on restart." |
| `Actions:` | when there's something to do | one point per change, never several folded into one, each with its specifics (names, numbers, defaults, the exact command or path), starting with a verb. Agreed ones plain; `(suggested)`, at the end, one the agent thinks is needed but the person didn't confirm, never asked again under `Open questions:`; `(optional)`, one they left optional; `(I'll do this)`, one they take on themselves |
| `Open questions:` | when one is left | what the agent needs answered |

Exact text the person agreed on (code, config, a table, copy) goes under the
Decision or Action it settles, as a short fenced block, written as agreed: no
drafts, no file contents, no section of its own. Compile keeps its lines as
written (spec 06). A section with one point keeps it on the label's line; with
several, each follows as a `- ` line. Each point is in one section only: a
settled change is an Action, never a Decision as well. It sticks to what the thread discussed,
and may refer to other parts of the reply; no mention of a thread, no preamble.

```
Context: Discussed whether the 5-minute TTL suits admins; the logs show admin sessions average 40 minutes.
Decisions: Keep one Redis store, not a separate admin store: no gain for the extra moving part.
Actions:
- Use a 30-minute TTL for admin sessions, 5 for the rest.
- Add a test for the admin TTL (suggested).
Open questions: Should guests get a shorter TTL than 5 minutes?
```

**The verdict is the switch's default**, until the person sets the switch; it
never overrides them: `include` when the summary holds a decision, an action or
an open question; `exclude` when it holds only `Context:`, the thread having
only explained, confirmed or explored. Once the person sets the switch, the
summary's prompt carries its state; on, it is sent even when it holds only
`Context:`.

**Switched on with no summary yet**, one is asked at once, the same way.

Included, the summary goes into the compiled prompt in document order under its
block's quote (§9); a thread on an earlier reply's goes first, led by where it
came from. The mod never decides what matters: the model writes the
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
`$.state` under an id of Synaptik's own, not by the block's position:

| Field | What for |
|---|---|
| its key (`"3"`, `"3.1"`) and anchor: the block's text, and the line or row (`source`, `text`, `reference`) | the block drawn above the ready line, the summary request's reference, the compiled lead |
| its agent's id | knowing its view, its turns and what's typed there |
| whether it's on an earlier reply | which threads the band offers and the reply's margin shows |
| its agent's ready line and latest answer | the rows the block and the summary are drawn at |
| its switch, whether the person set it, its latest summary, how many answers it covers | the switch and the quote |
| how many answers it has had | the switch shows after the first (#270); whether a new summary is due |
| its conversation as text, on the reply under review only | seeding a new agent when Claude Code has dropped the old one |

A mod reload keeps them; a resume starts without them (#276).

**Before the main conversation's first turn** a thread works, on a fresh or
resumed session alike: the agent forks the conversation as it stands.

**A new reply** keeps every thread, as a thread on an earlier reply (D24, #194):
- its conversation's text goes, the rest of its record stays (a few KB, no cap);
- it's switched off, the switch back to the verdict's: the review that brought
  the reply most likely sent its summary. Talked to again, its summary is asked
  as usual, over the whole thread, and the verdict sets the switch; a repeat of
  what was sent is the main agent's to sort out. One that didn't go with a
  prompt the person typed comes back only when they switch it on;
- it's reached from `/tasks` or the agent list, where its label names its block.
  In its view all is as before: the block above the ready line, the summary
  under the latest answer, `◂ back` and the switch on the band;
- its summary's `Context:` also says what the block proposed, since the main
  conversation no longer has it in view;
- the new reply's blocks have no threads: discussing one starts a new thread,
  even on a block repeated word for word.

`/synaptik off`: the band and the view's drawing pass through, and no summary
is asked after a turn. `on` brings it all back, and asks for a summary of the
turns missed.

**Limits:**
- The reply is out of sight while the agent's view is open: `◂ back` is one
  press.
- A thread on an earlier reply is reached from `/tasks` or the agent list only.
- A discuss from the reply on a thread whose agent is dead (stopped, dropped)
  starts no agent, so none shows under the prompt box: `▸ back to discussion`,
  pressed, replaces it.
- Ended thread agents stay in `/tasks` for the session; no call removes them.
  After a resume they show there as "cannot be opened", and the threads are
  gone (#276).
- Its own answers aren't reviewed in its view (#277).
- A permission prompt from the agent replaces the prompt box wherever the person
  is, as for any background agent; the band says nothing of it (#253).
