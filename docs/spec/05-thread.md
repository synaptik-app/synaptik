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
| The reply (`d`, or a click on `❝ discuss`) | The agent starts, or is found, and the band's last line offers `▸ open its thread`; `ctrl+x tab` and ⏎ opens it |
| Claude Code's agent list, or `/tasks` | Claude Code's own: a thread's agent is listed as any agent is, ended ones under Completed |

With several threads, the band offers the selected block's thread, with a count:
`▸ open its thread · 3 threads`. The others are reached by selecting their block
(marked `❝`), from the agent list, or from `/tasks`.

**Its label** is the agent's `description`, shown in the agent list and
`/tasks`: `❝ block 2 · retry: sync throws`, `❝ block 4 line 3 · <subject>`,
`❝ block 5 row 2 · <subject>`. The subject is a few words from the block, or from
its line or row. ⚠️ How the subject is found (the part's own words, or a word or
two asked of the model) is to settle in the build.

**An agent Claude Code has dropped** (an ended one, after a while: `no agent under
that id`) is replaced: opening its thread starts a new agent for the same block,
its prompt carrying the thread so far, which Synaptik keeps (below).

### In the agent's view

```
❝ "Use Redis for the session cache, keyed by…"            the block, dim: the first row, the prompt that started it

❯ why not memcached?                                       the person, in Claude Code's prompt box

⏺ Memcached has no persistence, so a restart drops…        the agent's answer, its tags cut
  ⎿  goes with your review:                                the latest reply's summary, dim, labelled by its fate
     Actions: Add a 5-minute TTL to each entry.
     Decisions: Keep Redis; memcached loses sessions on a restart.

Synaptik  ❝ block 2 · 4 turns                              the band, while this view is open
⎿ [ ◂ back to the reply ]  [ ✓ include in review ]
```

**The block** is the agent's first row, the prompt Synaptik started it with,
drawn dim as a thread's anchor: a block's first rows laid out for the width, a
code line in its fences, a row as a record (`Option: Redis`, one field a line;
an empty header or a cell past the last is `Column N`, an empty cell left out,
an empty row `(empty row)`). ⚠️ Drawing that row is a `UserMessage` rewrite in
the agent's view.

**Each prompt the person submits in the view carries the thread's
instructions** beside it, as `context` (`prompt.submit`), while one of
Synaptik's thread agents is in view (the band's `view.agentId`): the block and
which part, the summary rules (below), the switch's state, and the tags to end
with, whatever the person asks about format. The prompt's text is unchanged. A
prompt in any other view passes untouched. The instructions are in
`src/prompts.ts`.

**Every reply ends with its tags**, `<summary>…</summary>` and
`<verdict>include|exclude</verdict>`. In the view they are cut
(`AssistantMessage`, the text rewritten; the transcript keeps them). A reply
without them is drawn as it is, and the summary stays as it was.

**The latest reply's summary hangs under it**, dim, led by `⎿`, with its fate
first: `goes with your review:` while the switch is on, `not sent · switch it on
to include` while it is off, then the sections. Older replies show none. An
empty summary while on reads `goes with your review: nothing yet`.

**The band**, while a thread's view is open, holds `◂ back to the reply`
(`$.ui.view({})`) and the include switch, under a line naming the thread and its
turns. No switch until the thread has answered (#270). Its notes, beside it as
in the review: `writing…` while a summary is being written on switch-on.

**Tools and permissions** are the agent's own, under the session's mode: its
permission prompts are Claude Code's, wherever the person is. It may start
subagents of its own.

### Include / exclude

**Each reply brings the thread's summary and a verdict**, written by the agent in
the same turn: no second call.

**The summary is written for its use**: the person's next prompt to the main
conversation, under the block's quote. It comes in sections, each label once and
only when it has something: `Context:` first, in a line, only when the Actions or
Decisions rest on something the main conversation never saw (what the agent
found or ran, what the person told it: "Context: The thread counted the
fixtures: `code.md` is 99 lines, not 120."), `Actions:` (changes to make and
work to carry out; what the agent already did goes in `Context:`, so it isn't
done again), `Decisions:`, and `Open questions:` only if one is left. A section
with one point keeps it on the label's line; with several, each follows as a
`- ` line. It sticks to what the thread discussed, and may refer to other parts
of the reply. Not what was only explained; no recap, no mention of a thread. A
thread that only explained has an empty summary and `exclude`; switched on
anyway, it gets a `Context:` section of a sentence or two.

**The verdict is the switch's default**, until the person sets the switch; it
never overrides them. When a verdict changes the switch, the reply says so in
one sentence of its own ("I put this in your review so the main conversation
runs the check."). Never when it stays as it was. Once the person sets it, the
instructions carry its state: on, every reply's summary sends something; off,
the summary may be empty.

**Switched on with no summary yet**, one is written at once with
`$.model.complete({ from: { agentId }, prompt })`: one request after the agent's
own conversation, served from its cache, with no tool and nothing in its view.
⚠️ Refused for an agent "past the 16 that answered last" or silent since a
compaction: then the summary waits for the next reply, and the note says so.

Included, the summary goes into the compiled prompt in document order under its
block's quote (§9). The mod never decides what matters: the model writes the
summary and suggests the verdict, the person sees both. To change the summary
they ask in the thread ("drop the second point"), and the next reply rewrites
it; or they edit it in the prompt box before sending.

### What reaches the main conversation

**Nothing but the summary.** Each of the agent's reports is consumed
(`agent.report` → `{ consumed }`): the main conversation gets no notice and
starts no turn. Its replies aren't reviewed on their own (D52): its work reaches
the review through the summary.

### State and lifetime

**A thread is Synaptik's; its agent can be replaced.** Each thread is kept in
`$.state` with `lasts: "transcript"`: its block or part, its agent's id, its
switch and whether the person set it, its latest summary and verdict, and its
conversation as text (the person's messages and the replies, less their tags),
read from the agent's turns. A reload, a restart or a resume brings them back.
The conversation text is what seeds a new agent when Claude Code has dropped the
old one.

**Before the main conversation's first turn** a thread works, on a fresh or
resumed session alike: the agent forks the conversation as it stands.

**A new reply** discards the review's threads (D24) until #194 says how a thread
outlives its reply; their agents stay in the agent list and `/tasks`.

`/synaptik off`: the band and the view's drawing pass through, so the agent's
tags show as written; prompts in its view carry no instructions. `on` brings it
all back.

**Limits:**
- The reply is out of sight while the agent's view is open: `◂ back` is one
  press.
- Ended thread agents stay in `/tasks` for the session; no call removes them.
- A permission prompt from the agent replaces the prompt box wherever the person
  is, as for any background agent; the band says nothing of it (#253).
