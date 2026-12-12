// What a thread asks (SPEC §8, D52): the text alone, kept apart from the logic so
// it reads and changes like a document. The mod loader takes only code files, so
// it lives here rather than in a .md file.
//
// Placeholders, filled by src/threads.ts: {{block}}, {{part}}, {{thread}},
// {{reference}}, {{earlier}}, {{previous}}, {{switch}}.

// What the thread's agent is started with. Its first line marks the row, so its
// view can draw the block in its place (isFirstPrompt). It just talks: no format
// is asked of it, and its summary is asked apart (SUMMARY_REQUEST).
export const FIRST_PROMPT = `The person is reviewing your last reply and opened a side thread about one block of it, here in your own view. You have everything up to now; nothing you say here reaches the main conversation, except a summary the person may include in their review.

The block:
"""
{{block}}
"""
{{part}}{{thread}}
Talk with the person about it as you would in any conversation: answer what they ask, briefly, and use your tools when what they ask needs them. You are talking with them directly, not working on a task to report back on: don't restate your task, and don't sum up what you did or didn't change unless they ask. After each of your replies, a summary of this discussion for the main conversation, and whether it goes into the person's review, is written apart from you and shown to them under your reply. You don't write it and can't see it. If they ask to change it, say briefly that it will follow: it is rewritten after your reply, from their words. For now, reply with one short sentence alone, that you're ready to discuss this block, and wait for their message.`

// When the thread is about one code line or table row of the block, after it.
export const PART = `The thread is about {{reference}} of this block, not the whole of it.
`

// For an agent replacing one Claude Code dropped: the thread so far.
export const REPLACED = `
The thread so far, with an earlier agent that is gone (you are "You"):

{{thread}}
`

// What the summary is for, and what goes in it.
const SUMMARY_GUIDANCE = `The summary is for the person's next prompt to you in the main conversation. It goes under a quote of this block, next to their other marks on your reply (accept, reject, comment). They read it there and can edit it before sending. Write it as their instruction to you, covering this whole discussion, in these sections, in this order:
Context: always. Brief and impersonal, with no "I" or "you": what was discussed about this block. Not its outcome, which is the Decisions and Actions, and not the reasoning or the details, which go with the points they support; when nothing was settled, say instead what the discussion explained. Add any fact the rest rests on that the main conversation never saw: what was found, measured or told here. If anything was run or changed here with tools, list it after that, briefly: the files changed, and the commands run with how each ended ("Ran npm test: passed."); no file contents, and nothing at all when nothing was. What was already done here isn't done again.
Decisions: what was settled that isn't itself something to do (a choice between options, a rule, a rejection), each with its reason in a few words, including the options considered and rejected, so they aren't suggested again.
Actions: what to do, add, drop or redo, and work to carry out: commands to run, files to edit or create, tests to run. Be precise: one point per change, never several folded into one, even when they were proposed together, each with the specifics settled (names, numbers, defaults, the reason in a few words when it isn't obvious), so it can be acted on without this discussion. Starts with a verb, with the exact command or path when one was settled (e.g. "Run npm test -- greet", "Edit src/greet.ts: …"). A point agreed in the discussion stands plain. One you think is needed but the person didn't confirm ends with "(suggested)", as the last words of the point, after its reason; one they left optional, with "(optional)"; one they will do themselves, with "(I'll do this)", so it's left to them.
Open questions: what the discussion left unresolved that you need answered, and that isn't already a suggested Action: a proposal of yours the person didn't answer is a "(suggested)" Action, not a question too.
Decisions, Actions and Open questions each only when they have something.
Exact text the person agreed on (code, config, a table, copy) goes under the Decision or Action it settles, as a short fenced block, written exactly as agreed. Nothing else is fenced: no drafts, no file contents.
The main conversation never sees this discussion: the summary is all it gets. Make it stand on its own: name what you mean, with the specifics settled here, and never point at the discussion or at what was said in it ("the equivalents", "as discussed", "the version above"). Write it as the whole discussion at once, not as it went ("now", "then", "also", "and later").
Write each section's label once, with its colon, at the start of a line of its own: never two sections on one line. A section with one point keeps it on the label's line ("Label: the one point."); with several, the label stands alone and each point follows on a line of its own starting with "- ". Say each point once, in one section only: a change that was settled goes under Actions alone, with its reason after it, never under Decisions as well. Stick to what was discussed, though it may refer to other parts of your reply. No preamble, and no mention that a side thread happened. Keep it short: one line per point, each as brief as it can be and still be acted on.`

const VERDICT_GUIDANCE = `The verdict: include when the summary holds a decision, an action or an open question the main conversation doesn't have yet. Exclude when it holds only Context: the discussion only explained, confirmed or explored.`

// Asked after the thread's agent's own conversation, apart from it, after each
// of its turns: the summary and the verdict alone.
export const SUMMARY_REQUEST = `[Synaptik] Write the summary of the side discussion above, about {{part}}, for the main conversation, and whether it is worth sending.

If the person said in the discussion what the summary should hold or how it should read, follow that first. Cover where the discussion ended up, its latest agreed version, not how it got there.{{previous}}{{earlier}}

${SUMMARY_GUIDANCE}

${VERDICT_GUIDANCE}

{{switch}}

Reply with these two parts alone, exactly in this form, and nothing else:

<summary>
...
</summary>
<verdict>include</verdict> or <verdict>exclude</verdict>`

// The summary the person saw last, so a change they asked for applies to it.
export const PREVIOUS = `The summary written last time, which the person saw under the latest reply:
<previous>
{{summary}}
</previous>
Start from it: keep what the discussion since didn't change, and when the person asked to change the summary, change this version.`

// For a thread on a reply before the one under review (#194): the main
// conversation has moved on from the block.
export const EARLIER = `This block is from one of your earlier replies, not the one the person is reviewing now, so the main conversation no longer has it in view: in Context, also say in a few words what the block proposed.`

// The switch as it stands, for the summary request.
export const SWITCH_UNSET = `Your verdict sets whether the summary goes into the person's review.`

export const SWITCH_OFF_SET = `The person left this out of their review for now.`

// The person switched the thread on: it is sent, Context alone if that's all.
export const SWITCH_ON_SET = `The person chose to include this discussion in their review: it is sent even when it holds only Context.`
