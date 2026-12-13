# Threads

### D46 — A thread on a code line or table row
**Status:** settled · added 2026-11-05

Extends D43, D44 and D52. Stepped into a code block or table, `d` opens a thread
on that part, keyed as its mark is (`3.5`). It is the block's thread's sibling,
not part of it: a code block can hold a thread on line 4 and another on line 12,
each with its own summary and switch.

**The fork reads the whole block, and which part.** A line alone loses what it is
in, so the prompt quotes the block and names the part as the review would
(`line 4: "…"`). **The thread shows the part alone** (in the agent's view, its
first row, D52), as Markdown that draws on its own: a code line in its block's fences (keeping its colours), a row as a record
of its header's names and its cells (`Option: Redis`, one a line), drawn
whole rather than cut at three rows. A one-row table drawn as a grid is laid
out by the terminal's width, not the pane's, and wraps in a narrow pane; a
record reads the same at any width (#233).

**In the review** the summary nests under the line's reference, as a mark on the
line does, and its block is quoted first for context (`spec/06-sending.md` §9). Clearing follows
the marks: Backspace on the block takes out its own mark or included thread first,
then its lines' marks and included threads, so nothing cleared is still sent.

**Considered:** a range of lines (no way to select one yet); a thread on the
block with the line quoted in the first message (the person would type what
stepping in already said, and the margin couldn't show where it is).

**Revisions**
- **2026-11-05** — before, `d` on a line or row toasted "discuss works on whole
  blocks for now".
- **2026-11-23** — a row shows as a record, not a one-row table under its
  header (#233).
- **2026-12-09** — with D52, the part shows at the top of the agent's view, not in
  a pane; each line or row has its own agent.

---

### D52 — A thread is its own fork agent, talked to in its view
**Status:** settled · added 2026-12-09

Replaces D14, D45 and D51 (#272). **Discussing a block starts an agent for it**,
a fork subagent (`$.agent.spawn({ subagentType: 'fork' })`): it has the main
conversation, its tools and the session's permission mode. **The person talks to
it in its own view**, with Claude Code's prompt box, and Synaptik reads a summary
and a verdict from each of its replies. There is no pane and no field of the
mod's.

**Why:** the pane imitated Claude Code inside a box: a field that couldn't grow,
a queue, cancel, a spinner, and no sign of a permission prompt (#245, #240,
#234, #253, #146). Work that needed tools took a second agent and a bridge to it
(D51). The agent's view has all of that already, and keeps it as Claude Code
improves it. If Synaptik fails, the agent is still an ordinary Claude Code agent.

**Getting there.** Only the person's own press may switch the view
(`$.ui.view`), and a press in the reply never counts as theirs: neither a block's
`Client` nor a plain `Button` in the transcript (`not person-initiated`), and
the focus can't leave the reply's site for the band. So:
- **From the band** (its discuss, after `ctrl+x tab`), the press is the person's,
  and they land in the agent's view at once.
- **From the reply** (`d`, `❝`), the agent starts, and the band offers
  `▸ back to discussion`, with the keyboard on it: one `ctrl+x tab` and ⏎ opens it.
- **Whenever the selected block, line or row has a thread**, the band offers it,
  without taking the keyboard, so `ctrl+x tab` still starts the review; with
  several threads, with a count (`· 3 threads`). The others are reached by
  selecting their block (marked `❝`), from Claude Code's agent list, or from
  `/tasks`.
- **One agent per block or part**: discussing a block that has a thread opens its
  agent; it never starts a second. An ended agent isn't in `$.agent.list()`, yet
  its view opens, so the thread keeps it until the view is refused.
- **The view lands on the thread's newest row**, its latest answer: opened
  again, a fork's view would otherwise show the main conversation's history
  above it.

**Its label** says where and what: `❝ block 2 · retry: sync throws`, the block,
line or row (D46) and the subject, not the block's first words alone, which a
code block's lines and a table's rows share.

**The agent just talks.** Its first prompt carries the block, which part, and
the thread so far when it replaces a dropped agent, and says it is talking with
the person, not working on a task to report on (a fork restates its task and
reports what it did unless told otherwise). It is told that a summary is
written apart from it after each reply, which it can't see, so a request to
change the summary gets a brief "it will follow" rather than a guess. Nothing
asks it for a format, and nothing is added to what the person types in its view.

**The summary and verdict are asked after each of its turns**, apart from it:
`$.model.complete({ from: { agentId }, prompt })`, one request after the agent's
own conversation, served from its cache, with no tool and nothing in its view.
The prompt carries the summary rules, the summary the person saw last (a summary
isn't kept in the agent's conversation, so a change asked to it applies to that
version), and the switch's state, and asks for
`<summary>…</summary>` and `<verdict>include|exclude</verdict>`. Measured on
2.1.340 (#272): 1.3–2.0 s, about 47k tokens read from the cache and a few
hundred written per summary. The request runs apart from the hook that hears
the turn end, which passes the event on at once, so no hook waits on it; one
that doesn't answer within 30 seconds is cut (`signal`). A request that fails,
or is cut, leaves the last summary as it was. While one runs, the band's note
says `writing…`.

**Under the latest reply**, after a blank row, dim: the summary that goes, as a
quote (a `│` on each wrapped row); or, in its place, `○ not included in the
review` while the switch is off, `✓ included in the review · nothing to send
yet` for an empty one, `Writing the summary…` while the first is asked. The
glyphs are the switch's. Older replies show none. The summary is written as the
person's instruction to the main conversation, in sections (#194, revised):
- `Context:` always, impersonal (no "I" or "you", which the model mixed up):
  what was discussed about the block and what came of it, with any fact the
  rest rests on that the main conversation never saw; then what was run or
  changed, briefly (the files, the commands and how each ended, no contents),
  so it isn't done again.
- `Decisions:`, what was settled that isn't itself something to do, each with
  its reason, the options rejected included, so they aren't suggested again.
- `Actions:`, one point per change, each with its specifics: agreed ones plain;
  `(suggested)`, one the agent thinks is needed that the person didn't confirm,
  not asked again under `Open questions:`; `(optional)`; `(I'll do this)`, one
  the person takes on.

Each point is in one section only.
- `Open questions:`.

The last three only when they have something. Exact text the person agreed on
(code, config, a table, copy) goes under the Decision or Action it settles, as a
short fenced block, kept as written in the prompt; no section of its own. The
person's own words on what it should hold come first, and it covers where the
discussion ended up. The verdict is `include` when it holds a decision, an
action or an open question, `exclude` when it holds only `Context:`.

**The include switch is on the band** while the thread's view is open, beside
`◂ back`, under the thread's label, and shows only once the thread has answered
(#270). The
verdict sets it until the person touches it; from then on the summary's prompt
carries the switch's state; on, the summary is sent even when it holds only
`Context:`. Switched on with no summary yet, one is asked at once,
the same way. With `/synaptik off`, no summary is asked after a turn; `on`
asks one for the turns missed.

**The block stays in sight**: drawn dim above the agent's ready line, its first
answer, as the pane drew its anchor (a code line in its fences, a row as a
record, D46). The prompt row above it is Claude Code's header for the agent, which
no mod can redraw.

**Its results stay out of the main conversation.** Each report of a fork
Synaptik spawned is consumed (`agent.report` → `{ consumed }`, known by its
`provider`, so it holds whatever became of the thread): the main conversation
gets no notice and starts no turn, and no prompt is dropped. What the agent did reaches it only in the
thread's summary, which the person sends (D30). This replaces D51's rewording and
dropping: nothing in the main flow is held or dropped any more, and nothing is
added to the person's prompts (P1).

**Its own replies aren't reviewed** on their own: its work reaches the
review through the summary.

**The thread is Synaptik's; the agent can be replaced.** The thread (its block,
agent id, switch, summary, ready line and its conversation as text) is kept in
`$.state`, which a mod reload keeps, under an id of Synaptik's own: it holds its
own anchor, so it doesn't depend on the block's position in the reply on screen.
Claude Code can drop an ended agent at any time (`no agent under that id`), and
a resume leaves the old ones behind ("cannot be opened"); their transcripts
can't be read then. Opening or discussing such a thread on the reply under
review starts a new agent for the same block, its prompt carrying the thread so
far, when the view is refused with `no agent under that id`: from the band,
whose press is the person's. From the reply nothing tells a dead agent (the view
is refused for the press first, and a stopped agent's transcript still reads),
so the band offers the thread as it is, and the offer, pressed, replaces it.

**A thread outlives its reply** (#194). A new reply leaves every thread Synaptik
started in place, as a thread on an earlier reply: its agent goes on in its own
view, reached from `/tasks` or the agent list, with the block above its ready
line, the summary under its latest reply and the switch on the band, as before.
- **Its record shrinks** to what that needs: the agent id, the block and part,
  its key, the ready line, the latest answer, the summary, the switch, and how
  many answers it has had. The conversation's text goes: only a thread on the
  reply under review is ever given a new agent. A few KB each, so there's no cap.
- **The new reply switches it off**, and hands the switch back to the verdict:
  the review that brought the reply most likely sent its summary. Talked to
  again, its summary is asked as usual, over the whole thread; it may repeat or
  contradict one already sent, and the main agent sorts that out, asking the
  person when they conflict. A summary that didn't go with a prompt the person
  typed comes back only when they switch it on.
- **Its summary's `Context:` also says what the block proposed:** the main
  conversation no longer has the block in view.
- **In the review**, included summaries of earlier replies come first, before
  the marks on the reply under review, each led by `❝ On your earlier reply
  ("…"), block N:` and a few words of the block or line. The band counts them
  with the other threads.
- **Its agent dropped, it's gone:** there's nothing left to press, so it's never
  replaced, and its record stays, inert, until the session ends.
- Discussing a block the new reply repeats starts a new thread: the old agent
  hasn't seen the new reply.

**Before the main conversation's first turn** a thread works, on a fresh or
resumed session alike: an agent needs no request to replay, as `$.model.fork`
did (#195).

**A resume starts without threads** (#276): `$.state` doesn't outlive the
process, and `lasts: "transcript"` didn't help (Considered).

**Limits:**
- The reply is out of sight while the agent's view is open: `◂ back` is one press.
- Ended thread agents stay in `/tasks` for the session; no call removes them.
  After a resume they show there as "cannot be opened".
- Fullscreen only: the band is the way in. The classic renderer has no threads.
- A thread on an earlier reply is reached from `/tasks` or the agent list
  only: the band offers threads on the reply under review.
- A discuss from the reply on a thread whose agent is dead starts no agent, so
  none shows under the prompt box: the band's `▸ back to discussion`, pressed,
  replaces it.

**Rests on the spike on 2.1.337** (#272, branch `spike/thread-as-agent`) and
2.1.339's `from`.

**Considered:**
- The pane (D45), kept for its reply in sight: it reproduces Claude Code's prompt
  box, queue, cancel, spinner and permission waits, and needs a second agent for
  tools.
- A full-window pane (`placement: "full"`, 2.1.334): it goes full only when opened
  from the prompt, never from the reply or the band, and hides the reply as well.
- The main prompt as the thread's input, its submit taken from the main
  conversation: P1, and one box with two destinations.
- Claude Code's `/fork`: a separate session, listed in `--resume` and kept for
  good, which a mod can't delete.
- Landing in the agent's view straight from the reply: refused, for a `Client`
  and a transcript `Button` alike.
- The agent writing its own summary and verdict, in tags at the end of each
  reply: given once, in its first prompt, the format drifted ("a single line"
  dropped the tags), and a prompt typed in an agent's view raises no
  `prompt.submit`, so instructions can't ride along each turn.
- Keeping the pane in the classic renderer: two implementations of threads, for
  a renderer that gets no new features.
- The threads kept with the conversation (`lasts: "transcript"`): written into
  the transcript once per main-conversation turn, so threads opened before any
  turn are lost, and the turn that would keep them brings a new reply, which
  discards them (D24). Resumes are #276.
- Telling Synaptik's agents by `$.agent.list()`: an ended one isn't listed, yet
  its view opens, so a thread started a second agent every time.
- The block redrawn in place of the agent's first prompt row: that row is
  Claude Code's header, which a mod can't hook. Asking the agent to repeat the
  block costs tokens and rewords it.
- Marking a kept thread's summary as sent by finding it in the person's prompt,
  and asking later summaries for only what changed: a read of the transcript to
  guess what went, where the main agent can sort out a repeat itself (#194).
- A band offer or a `/synaptik threads` list for threads on earlier replies:
  `/tasks` and the agent list already list them, by their labels (#194).
- A cap on the threads kept: a dropped agent can't be detected, but its record
  is a few KB and can send nothing once switched off (#194).
- A spinner while the summary is asked: `Progress` animates only in a pane;
  under a reply it is plain text (#269), and a timer of the mod's own is
  machinery for a cosmetic.

**Revisions**
- **2026-12-09** — the summary and verdict are asked after each turn with
  `$.model.complete({ from })`, not written by the agent in tags with
  instructions added to each prompt: `prompt.submit` isn't raised in an agent's
  view (#272).
- **2026-12-10** — from the hand test (#272): the band offers the selected
  part's thread; the view lands on its newest row; the block is drawn above the
  ready line; the summary is a quote, its states in the switch's glyphs; the
  summary prompt is specific; reports are told by their provider; threads
  aren't kept across a resume (#276).
- **2026-12-11** — a thread outlives its reply: kept under an id of its own,
  switched off by the new reply, its summary first in the review (#194).
- **2026-12-12** — summaries always open with an impersonal `Context:` (what
  was discussed, what came of it, what was run or changed); `Decisions:` before `Actions:`,
  rejected options with them; actions marked `(suggested)` and `(I'll do this)`;
  agreed exact text fenced; `include` needs more than `Context:`.
- **2026-12-12** — the band's offer reads `▸ back to discussion`, after the
  discuss verb (was `▸ open its thread`).

---


## Extensions

### E1 — Branched sub-sessions (was D16, D17)
**Status:** dead · added by 2026-10-14

A full Claude Code session split off from a thread with Synaptik loaded, for
work that deserves a context of its own (#158).

**Why it died:** Claude Code's own `/branch` already gives a session of its
own, and a thread's tasks run in its agent, with tools, inside the session
(D51). Synaptik has nothing to add to either.

**Revisions**
- **2026-11-20** — a thread no longer leads here: its tasks run in a subagent
  inside the session.
- **2026-11-23** — dead: `/branch` covers it, and D51 the thread's tools.

---

### E2 — A thread's tasks run in a subagent (was: promote a thread to a branched session)
**Status:** superseded → D51 · added by 2026-10-14

**A thread could hand its tasks to a fork subagent with tools**, started by the
person when the thread's agent said they needed tools. The subagent reported at
the end of every reply, and its report went into the suggestion beside the
thread's summary, or in its place once it was done. Design and spikes: #158.

**Replaced by D51:** the thread's agent steers the agent and answers its
reports; `<to-agent>` goes out at once; only the thread's summary goes into
the suggestion, with what the agent did in sections of its own; one
`<report status>` tag, cut in the agent's view.

**Revisions**
- **2026-10-24** — the `branch` button, and both contexts carried (#106).
- **2026-11-15** — a fork subagent, not a session (#158): Claude Code keeps
  every session and a mod can't delete one.
- **2026-11-20** — the thread's tasks, not the thread: the thread's agent marks
  them, the person runs them; the report in the suggestion.
- **2026-11-21** — superseded by D51: the thread steers its agent.

---

### E3 — Worktree isolation (was D19)
**Status:** dead · added by 2026-10-14

Branched sessions (E1) in git worktrees of their own, so one editing files
wouldn't leave the main session's picture of them stale.

**Why it died:** with E1. A thread's agent works in the session's own
directory, and the files it changes reach the main conversation in the
thread's summary (D51).

**Revisions**
- **2026-11-23** — dead, with E1.

---

### E4 — Summary-based merge between sessions (was D18)
**Status:** dead · added by 2026-10-14

A branched session's result (E1) brought back into the parent's review as an
editable include/exclude row: a summary of its decisions, and a change
manifest read from `git diff --stat` and its transcript (#159).

**Why it died:** with E1. What a thread's agent did reaches the review in the
thread's summary, under `Subagent:` (D51).

**Revisions**
- **2026-10-24** — merge back as a commit, into the parent's tray.
- **2026-11-21** — under D51, the thread's summary carries what its agent did.
- **2026-11-23** — dead, with E1.

---

### E18 — A thread opens with the person's likely first message
**Status:** proposed · added 2026-12-01

**When a thread opens, its fork writes the message the person is most likely to
send first,** and the pane's field shows it dim. Tab takes it into the field and
⏎ sends it, as the person's own message. Typing first drops it. An empty
suggestion shows nothing, and the field keeps its placeholder. A thread that
already has messages gets no suggestion.

**Why:** the first message is often the obvious one: "run this", "why not
Redis?", "is this safe on prod?". The cost is typing it. The suggestion predicts
the person's message rather than prescribing an action, so it can be anything: a
question, a doubt, or a request to do what the block proposes. The model picks
it, and the person sees it and chooses whether to send it. Nothing is sent
unless they take it and press ⏎ (P1), and the mod doesn't decide what to ask
(P2). A request to run what the block proposes goes to the thread's agent like
any other message, and its report comes back in the summary. That is the better
UX E7's Run verb was after.

**The fork's instructions:**

> The person just opened a side thread on this block of your last reply and
> hasn't typed yet. Write the message they're most likely to send first, as they
> would write it: one line, in their voice, addressed to you. It can be a
> question, a doubt, or a request to do what the block proposes. Don't answer
> it, explain it, or quote the block. If no one message stands out, write
> nothing.

It returns the message in `<suggestion>` tags, and anything outside them is
dropped. It is one more fork per thread opened. That fork reads the main
conversation from the cache, as a thread does (D14), so it costs about the block
and one line.

**Open questions** (⚠️ unverified against the API):
- **Dim text: yes.** `Input`'s `placeholder` is drawn dim in an empty field, so
  the suggestion can stand in for `ask about this block`, and typing drops it.
- **Tab to take: not built in.** `Input` has no key handler. In a `Pane`, Tab
  moves the focus ring, and `ui.focus` fires first. A `ui.focus` hook could keep
  the ring on the empty field and put the suggestion in it as its `value`, the
  way a queued message is put back (a new `inputSeq`). But `ui.focus` doesn't
  say which key moved the ring, so Down, or a click off the empty field, would
  take it too. And Tab no longer reaches the switch from an empty field until
  the suggestion is taken or typed over.
- **Arrival:** the suggestion lands a second or two after the pane opens. If the
  person has typed by then, it is dropped.

**Considered:** a menu of set actions on the thread (`run it`, `explain`):
another set of buttons, and it prescribes the action instead of predicting the
message.

**Revisions**
- **2026-12-09** — with D52 there is no field of the mod's: the person writes in
  Claude Code's prompt box, in the agent's view. The likely first message would
  be a suggestion there (`$.prompt.suggest`, taken with the person's own keys as
  D30's is), written by a `$.model.complete({ from })` over the main
  conversation. The open questions above are moot; whether a suggestion shows
  in an agent's view is the new one.

---

## Superseded

### D14 — Thread isolation via `$.model.fork`
**Status:** superseded → D52 · added by 2026-10-14

**Replaced by D52** (2026-12-09): a thread is a fork agent of its own, talked to
in its view, not a `$.model.fork` per message. What D14 kept holds there:
nothing from a thread reaches the main conversation except its summary, sent by
the person.

**A thread is a `$.model.fork`,** a separate model call whose request and reply
never enter the main conversation's message list, so crosstalk is impossible by
construction. Nothing from a thread reaches the main conversation except its
summary, when included: compiled into the suggestion and sent by the person (P1,
D3).

**The fork carries the mod's own instructions** (`src/prompts.ts`): answer the
person's message about the block, briefly; any tool call is refused; then a
summary and an include/exclude verdict, in tags the pane strips before anything
is shown or sent. This is the mod instructing its own call, outside the main
conversation (P1).

**`fork` is single-shot.** For a multi-turn thread the mod re-sends the
accumulated side Q&A on each message and owns that history itself, in memory. It
reads the main conversation from the cache, so a thread costs about its own text
(D45). Where threads are drawn is D45.

**Revisions**
- **2026-11-04** — the fork also writes the summary and a verdict with each answer
  (D45).
- **2026-11-10** — states the fork's instructions; "a thread never calls
  `$.prompt.submit`" dropped, since the mod never submits.
- **2026-12-09** — superseded by D52 (#272).

---

### D45 — Threads in a pane of their own, one per block
**Status:** superseded → D52 · added 2026-11-02

**Replaced by D52** (2026-12-09): no pane and no field; the person talks to the
thread's agent in its view, with Claude Code's prompt box. Carried over: the
summary's sections, its verdict setting the switch until the person touches it,
the summary hung under `⎿`.

**A thread gets its own pane, one per block** (#106). It places D14's threads after
D41: a fullscreen review happens in the reply and the navigator is classic-only,
so the thread can't be the navigator's body. It doesn't go under its block in the
reply either: a conversation grows, would push the reply around, and the
transcript can't scroll to a block (#64). A pane gives typing its own field and
scroll, and sees Esc.

**The field is a fixed 6 rows.** Claude Code wraps and scrolls it, and `\` then ⏎
is a new line. Grown to fit its text, it would have to predict how Claude Code
wraps it beside its key hint, and a row counted short hides the text (#146).

**Include is a switch**: a button showing its state; no hotkey, since the field
holds the keyboard and ↓ reaches the button. **The thread's own fork adds a summary
and an `include`/`exclude` verdict after each answer**, in tags the pane strips:
one call, about a tenth more per message (#156). The verdict sets the switch until
the person touches it. Once they set it, no verdict is asked for: on, every
answer's summary is written as one the person chose to send (`INCLUDED_ANYWAY`);
off, only the answer is asked for, and switching on writes the summary then.
Closing (Esc) writes a summary only when an answer came without one. A verdict in
the same call, rather than a separate classifier call (`$.model.classify`).

**The summary is written for its use**, as the person's instruction to the agent,
in sections: `Actions:` (changes and work to carry out — both are what the agent
does next), `Decisions:`, `Open questions:`, and `Context:`: for a thread switched
on with nothing else to send, kept to a sentence or two, and first, in a line,
when the Actions rest on something the main conversation never saw (an agent's
finding, what the person told the agent). Not a recap: a thread
can't run commands and the main conversation has to (`src/prompts.ts`). It sticks
to the thread's discussion but may name other parts of the reply, since a row is
often weighed against its neighbours. **It hangs under the switch**, led by `⎿` as
a tool's result hangs from its call, **and only while the switch is on**: what is
shown is what goes. Its state is a note beside the switch. Editing it is the prompt
box's job, as for every other mark: an editor in the pane would need its height
from how the summary wraps, which can't be measured, and asking the thread to
change it does the same with nothing to build.

**The review lets go** when a thread takes the keyboard and when it closes:
`$.ui.focus` can't move the keyboard back to it, and a review left on named ↑/↓
on the band while they recalled prompt history.

**Rests on the spike on 2.1.309:** forks run in parallel, so threads need no
queue, and a thread costs about its own text (spec 08, Q6).

**Considered:** `q` or a close button to leave a thread (the field types `q`, and a
close from the plugin hands the keyboard to the prompt just the same, so Esc does
it all); a thread inline under its block (above); one pane switching between
threads (tabs come free when docked); an editor for the summary in the pane, or
carrying a summary into a comment: the summary is edited in the prompt box, or
rewritten by asking the thread.

**Revisions**
- **2026-11-04** — the summary and the switch's default come with each answer
  (#156). Before, the summary was written on close, so it appeared only after the
  person had left, and every switch was set by hand.
- **2026-11-05** — the summary comes in sections: a label on every line
  (`Context:` three times over) read as noise.
- **2026-11-06** — the summary hangs under the switch, only while it is on; a
  `Summary:` heading repeated what the labels say.
- **2026-11-06** — the field is a fixed 6 rows, not grown with its text (#146).
- **2026-11-06** — once the person sets the switch, the prompt follows it: a later
  verdict could come back `exclude` with an empty summary under a switch that was
  on.
- **2026-11-07** — corrected: a click on a block doesn't restart the review.
- **2026-11-21** — with an agent (D51), the summary gains a `Subagent:` section
  (`Done:`, `Changed:`, `Still on:`), and every answer
  carries `<next>agent</next>` when its tasks need tools.
- **2026-11-22** — the answer says when its verdict changes the switch; the
  summary opens with `Context:` when its Actions rest on what the main
  conversation never saw; `<next>agent</next>` starts the agent, on the
  person's word (D51).
- **2026-11-24** — the sentence saying a verdict changed the switch is only in the
  answer to the person's message, never in the answer to an agent's report.
- **2026-11-27** — a message sent while the answer to the last one is pending
  waits, and the queue goes out together once it lands (#245): sent at once, a
  second fork answered without the first answer, and the last to land wrote
  the summary alone.
- **2026-12-02** — an editor for the summary in the pane considered and left out.
- **2026-12-09** — superseded by D52 (#272).

---

### D51 — A thread's tasks run in its agent
**Status:** superseded → D52 · added 2026-11-21

**Replaced by D52** (2026-12-09): the thread is the agent, so there is no second
agent, no start question, no `<to-agent>` and no report tag. Its reports are
consumed (`agent.report`) instead of reworded and dropped. Carried over: its own
replies aren't reviewed.

Replaces E2 (#158). **A thread can hand its tasks to an agent of its own**, a
fork subagent with tools, when the thread's agent says they need them. The
thread then works like the main conversation with its subagents: the thread's
agent hears every report, steers the agent on the person's word, and its
summary is the one account that goes into the review. Discuss is not another
way to start agents: Claude Code has `/btw`, forks and its own agents for that.

**The thread's agent decides; the session's permission mode says how it
starts** (#225). While the thread has no agent, an answer whose work needs tools
(a search, a command, an edit) ends with a sentence of its own about it,
fitted to the work, and carries `<next>agent</next>`, the include switch on or
off. In **auto mode** the agent starts at once, and the answer says so ("I'm
starting an agent to count the fixtures."): the person chose auto mode in
Claude Code, which is choosing that work runs without asking. In **any other
mode**, plan mode included, Synaptik asks just above the field:

```
▶ Start an agent on these tasks?   [ start ]  [ not now ]
```

`start` runs it; `not now` leaves `◼ Agent not started · tell the thread what to
do next` in the thread, and nothing more happens until the person writes;
writing instead counts as not now. So nothing runs, costs or asks for
permission unless the person chose it, by auto mode or by `start` (D30).
Whether an agent is needed is the thread's agent's call, made in its answer:
Synaptik starts it whatever the summary holds (P2). In plan mode the agent
inherits plan mode: it reads and searches, and changes nothing.

**The mode is read, never touched.** Claude Code tells it to its settings hooks
(`classic.UserPromptSubmit` and `classic.Stop` of the main loop), which
Synaptik reads and passes on unchanged: no prompt is blocked or changed, so
this is no interception (D24). No event tells of Shift+Tab, but the prompt's
hint line is drawn again when the mode changes (`shift+tab to cycle` shows
outside the default mode): a change seen there since the last reading leaves
the mode unknown, and an unknown mode asks. So the agent starts unasked only
when the last reading was `auto` and nothing changed since; right after
switching to auto, the thread asks until the person's next prompt. Its tasks are the
summary as it stands, or, with none (a thread switched off asks for the
answer alone, D45), the thread itself; no summary is written first. The
include switch turns on unless the person set it. The agent is not tied to the
switch after that.

**The pane has no lasting button for it**, to start it or to open it: only the
one-time question above, outside auto mode, as Claude Code asks before a tool
runs. Claude Code's agent list holds the agent, with its state, and opens its
view.

**The agent is a fork** (`$.agent.spawn({ subagentType: 'fork' })`): it has the
main conversation, plus the block, the thread's messages and its summary
whole, as its tasks. It runs under the session's permission mode. Its prompt
(`src/prompts.ts`) says what it is for, and who "the coordinator" is: Claude
Code frames Synaptik's messages to it as the coordinator's, and the agent
can't know that this is the thread.

**Its own replies aren't reviewed.** It is the thread's tool, not something the
person reviews on its own: what it did reaches the review through the thread,
in its reports, the thread's answers to them, and the summary's `Subagent:`
section. Reviewing its replies in its view would take a review per view,
sending by `$.prompt.fill` (a D30 revision), and telling apart the rows it
inherited from the main reply's, which share their ids (#219).

**The loop:**

| Event | What happens |
|---|---|
| The person writes in the thread | The thread's agent answers. If the answer changes the agent's work (a new, changed or dropped task, a revert), it carries `<to-agent>…</to-agent>`, which Synaptik sends at once (`$.session.send`): the person chose to send when they pressed ⏎. Otherwise no tag, and the agent is left alone. |
| The agent reports | The thread's agent answers on its own, in the pane ("it finished X and changed these files; it waits for you to choose A or B"), and rewrites the summary. That answer never carries `<to-agent>`, so a report never starts another agent turn: only the person's next message can. |
| The person answers the agent in the thread | It reaches the agent through `<to-agent>`. |
| The person talks to the agent in its view | What they type joins the thread as theirs, to the agent (`› to agent: …`), taken in `session.append` from the agent's rows the person sent; what Synaptik sent comes stamped as the coordinator's, and the thread has it already. The agent's next report says what was settled (`Settled with you:`), and the thread carries on from both. |

**The thread's agent, and what it is sent, are outside the main flow**, as a
thread's fork is (P1): neither reaches the main conversation, and what the
agent did reaches it only in the thread's summary, which the person sends
(D30). So `<to-agent>` needs no press of its own, and it is no exception to
P1: the answer says what it asked the agent, a dim `▶ Sent to agent` line
under it shows that it went, and the words are in the agent's view.

Nothing is queued on Synaptik's side: Claude Code hands a message for a
running agent over at its next tool call, inside its turn, and a message for
a finished one resumes it. Every agent turn ends in its `turn.complete`, with
the whole answer, however it was woken: the automatic answer hangs off that.

**It always reports.** It writes to the person as in any chat, ending its
prose with any question, asked plainly. Then, last, one tag:

```
<report status="done | needs-you">
Done: what it did, and what it found
Ran: the commands that changed or checked something (tests, builds,
  migrations), and how each ended; not reads or searches
Changed: the files it changed, by any means
Not done: what is left, and why
Settled with you: what the person decided or told it directly, in their words
Questions: what it needs from the person (only with needs-you)
</report>
```

`status` is about its tasks: `done`, resolved; `needs-you`, it stopped with
something for the person (a question, a tool it couldn't run, a choice).
Whether it is running at all is Claude Code's (`$.agent.list()`). The files
come from the report: Synaptik reads nothing out of its transcript, and a file
written by a shell command has no `Edit` or `Write` call.

**In its view, the report is cut.** Its rows draw without the tag
(`AssistantMessage`, the text rewritten: the transcript, and `turn.complete`,
keep it whole), and a dim `⎿ reported to the thread · <state>` takes its
place. Only a `<report status="…">` tag opening a line, only in the view of
one of Synaptik's agents: a tag it asked its own agent for, not something read
out of the main conversation. A `<report` inside a line is text: a fork's view
shows the main conversation's reply too, and that may mention one. A closed tag is cut alone; an open one, still streaming, to the
end of the text.

**The summary is the one account.** Only the thread's summary goes into the
suggestion, written knowing the agent's reports. What the agent did is said
as the agent's, so the main Claude knows the files changed under it:

```
Context: …                     where the Actions come from, when the main conversation never saw it
Actions: …                     what is left for the main conversation
Decisions: …
Open questions: …
Subagent:
- Done: …                      what it carried out, checked or ran, so it isn't done again
- Changed: …                   the files
- Still on: …                  only while it runs
```

Without its `Context:` line, an Action that rests on the agent's finding, or
on what the person told the agent, reads as out of nowhere (D45).

`Subagent:` holds only the sub-points that have something. When the agent
starts, the summary is rewritten with the tasks moved to `Still on:`; each
report's answer moves them on. Each report is a thread entry, which the
thread's agent reads whole; the pane draws it as one dim line, how the run
ended and how long it took (`⏺ Agent finished · 15s`), since the thread's
answer under it already says what the agent did. None goes into the suggestion.

**In the UI it is "agent"**, as Claude Code says, and a stopped one is
"waiting for you". In the tag it stays `needs-you`, which is clearer for the
agent.

| Where | What it shows |
|---|---|
| The pane | no button: a line for each report, what was sent to the agent and what the person wrote to it, as the thread's entries |
| Claude Code's agent list | its row relabelled, `Synaptik · <block> · <state>` (`AgentRow`), and the way into its view. Claude Code decides when it hides; Synaptik reads `isHidden` and never sets it |
| The block's margin | `❝`, with an agent or without: the agent is the discussion's tool, not a mark of its own |
| The band | nothing of the agent |

**Its results stay out of the main conversation.** The first time it stops,
Claude Code tells the main conversation nothing. After a resume (a send, or
the person in its view), each stop adds a `<task-notification>` there, the
whole answer in `<result>`, and submits it as a prompt, which would start a
main turn. For Synaptik's own agents only, the notice is **reworded** (the
wrapper and task id kept, the text "A side task the person started from a
Synaptik thread", no result) and the prompt **dropped**: no turn, no transcript
row, one yellow "Prompt
dropped by a hook" line. This is the one exception to P1 and to D24's "no
interception of `prompt.submit`", and it holds only for these notices.

**State:** the agent ids are kept with the threads in `$.state`; after a
module reload, Synaptik claims the threads' agents again from them. An
agent's first `turn.start` comes before `spawn` returns its id, so when it
returns, `$.agent.list()` is checked: an agent already `completed` is read from
`$.session.messages({ agentId })` and handled as its `turn.complete`.

**Limits:** a thread is discarded with its reply (D24), so the person waits for
the agent before taking the review onward; one still running when a new reply
arrives keeps running, and its result joins no review (#194). Fullscreen only.

**Rests on the spike on 2.1.328** (#158); what it answered is in spec 08.

**Considered:**
- A press to send `<to-agent>`: friction, since the person just sent the
  message it answers. The answer says what it asked.
- Automatic rounds, the thread answering a report with `<to-agent>`: a loop
  with nobody watching. Left for later, once this has matured.
- The agent's report in the suggestion beside the summary, or in its place: two
  accounts of one thread, and the report is written for the thread.
- A list of Synaptik's agents, or the band naming one waiting for you: Claude
  Code's agent list already is the list, with its keys and opening, and the
  label says it.
- A fresh agent in place of the fork (#223): it hands every report back to the
  main conversation, where it starts a turn.
- The person asking for the agent in words, after the answer offered it, in
  every mode: in auto mode they had already chosen that work runs unasked, and
  outside it a question to answer is quicker than a message to write.

**Revisions**
- **2026-11-22** — no buttons: the answer offers the agent and starts it when
  the person asks; what the person types in the agent's view joins the thread;
  the report is cut only where its tag opens a line; the summary opens with
  `Context:` when its Actions rest on what the main conversation never saw;
  a report, and a message sent to the agent, each draw as one line in the
  pane.
- **2026-11-23** — the margin keeps `❝`: the agent's state glyphs read as a
  mark of their own. A report draws as `⏺ Agent finished · 15s`, or
  `○ Agent waiting for you`, with its run's time.
- **2026-11-24** — an agent that doesn't start, or a run that ends without a
  report, is a line in the thread, not a toast alone; a run that ended so
  leaves the agent `stopped` (#239).
- **2026-11-24** — no summary written before the start, and no start refused for
  an empty one: the agent works from the summary as it stands, or the thread.
- **2026-11-25** — its own replies are not reviewed, a decision rather than a
  limit to lift (#219, closed): its work reaches the review through the thread.
- **2026-11-27** — the thread's agent decides; auto mode starts the agent at
  once, any other mode asks (`start` / `not now`), the mode read from Claude
  Code's settings hooks (#225). Before: offered, then started on the person's
  words.
- **2026-12-09** — superseded by D52 (#272).

---

### D15 — Escalation ladder
**Status:** dead · added by 2026-10-14

```
accept/reject → comment → thread → delegate to main agent
```

Each rung is one keypress from the last. Start at the cheapest; promote when it
is not enough.

**A thread that needs tools does not abandon — it asks.** Its committed conclusion
can say "this needs running";
the main agent executes next turn and the result arrives in a response that can
itself be marked up.

**This closes the loop:** thread → conclusion with an action → main agent runs
it → new response → mark that up. The mod is iterative, not one-shot.

**Revisions**
- **by 2026-10-14** — the fourth rung was a branched session with tools, now a
  proposal; delegating to the main agent took its place.
- **2026-11-10** — dead: there is no ladder. Each action stands on its own (D1),
  and a comment doesn't turn into a thread. That a thread hands tool work to the
  main agent, through its summary, is D14 and D45.

---

### E6 — Auto-classify thread outcomes
**Status:** superseded → D45 · added by 2026-10-14

As it stood when D45 took it in: decide automatically whether a thread has
something worth sending, with `$.model.classify`. It would stage, never send,
and show the verdict in the thread pane as a state the person can flip, with
the summary it would send: a false negative silently drops a needed
conclusion, a false positive quietly adds noise.

**Done another way (2026-11-04, #156):** D45 has the thread's own fork give a
verdict with each answer, as the switch's default — no `$.model.classify`.

---

### D16–D19 — Branched sessions, depth, merge, worktrees
**Status:** superseded → E1–E4 · added by 2026-10-14

Dropping sub-sessions removes the entire distributed half of the design:
cross-session messaging, lineage tracking, merge semantics and worktree
isolation. MVP is **one session, one process**. Threads are flat — a thread
cannot spawn a thread, and if one surfaces a new question it stays in that
thread.

**Note:** D15's loop *narrows* the case for E1 rather than merely postponing it.
Tool access was the main argument for branching, and the delegate loop now
covers it. What remains is **context isolation** — keeping an hour of
exploratory work out of the main context. Real, but a smaller argument. Re-test
after living with the loop. (E1 found it stronger, 2026-10-24.)

