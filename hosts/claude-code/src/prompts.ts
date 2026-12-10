// What a thread asks (SPEC §8, D52): the text alone, kept apart from the logic so
// it reads and changes like a document. The mod loader takes only code files, so
// it lives here rather than in a .md file.
//
// Placeholders, filled by src/threads.ts: {{block}}, {{part}}, {{thread}},
// {{reference}}, {{switch}}.

// What the thread's agent is started with. Its first line marks the row, so its
// view can draw the block in its place (isFirstPrompt). It just talks: no format
// is asked of it, and its summary is asked apart (SUMMARY_REQUEST).
export const FIRST_PROMPT = `The person is reviewing your last reply and opened a side thread about one block of it, here in your own view. You have everything up to now; nothing you say here reaches the main conversation, except a summary the person may include in their review.

The block:
"""
{{block}}
"""
{{part}}{{thread}}
Talk with the person about it as you would in any conversation: answer what they ask, briefly, and use your tools when what they ask needs them. You are talking with them directly, not working on a task to report back on: don't restate your task, and don't sum up what you did or didn't change unless they ask. For now, reply with one short sentence alone, that you're ready to discuss this block, and wait for their message.`

// When the thread is about one code line or table row of the block, after it.
export const PART = `The thread is about {{reference}} of this block, not the whole of it.
`

// For an agent replacing one Claude Code dropped: the thread so far.
export const REPLACED = `
The thread so far, with an earlier agent that is gone (you are "You"):

{{thread}}
`

// What the summary is for, and what goes in it.
const SUMMARY_GUIDANCE = `The summary is for the person's next prompt to you in the main conversation. It goes under a quote of this block, next to their other marks on your reply (accept, reject, comment). They read it there and can edit it before sending. Write it as their instruction to you, covering this whole discussion, in these sections, in this order, each only when it has something:
Context: only when an Action or Decision rests on something the main conversation never saw: what you found, ran, measured or changed here with your tools, or what the person told you here. One line, in the person's voice, giving that fact itself. Never a line that only says what the person asked about or looked into ("I asked what X does and how to improve it"): the Actions say that already. What you already did here goes in Context, so it isn't done again.
Actions: what to do, add, drop or redo, and work to carry out: commands to run, files to edit or create, tests to run. One point per change agreed here, never several folded into one, each with the specifics settled (names, numbers, defaults, the reason in a few words when it isn't obvious), so it can be acted on without this discussion. Starts with a verb, with the exact command or path when one was settled (e.g. "Run npm test -- greet", "Edit src/greet.ts: …"). Something the person left optional is a point of its own, marked "(optional)".
Decisions: what was settled that isn't itself something to do, with the reason in a few words if it isn't obvious.
Open questions: only one the discussion left unresolved that you need answered.
The main conversation never sees this discussion: the summary is all it gets. Make it stand on its own: name what you mean, with the specifics settled here, and never point at the discussion or at what was said in it ("the equivalents", "as discussed", "the version above"). Write it as the whole discussion at once, not as it went ("now", "then", "also", "and later").
Write each section's label once, with its colon. A section with one point keeps it on the label's line ("Decisions: Keep Redis; durability isn't needed."); with several, the label stands alone and each point follows on a line of its own starting with "- ". Say each point once: a decision that is a change goes under Actions, with its reason after it. Stick to what was discussed, though it may refer to other parts of your reply. Leave out what was only explained or confirmed. No recap, no mention that a side thread happened, no preamble. Keep it short: one line per point, each as brief as it can be and still be acted on. If nothing in the discussion changes what you should do, write nothing.`

const VERDICT_GUIDANCE = `The verdict: include when the summary holds a change, work to carry out, or a decision the main conversation doesn't have yet. Exclude when the discussion only explained, confirmed or explored, and the summary is empty.`

// Asked after the thread's agent's own conversation, apart from it, after each
// of its turns: the summary and the verdict alone.
export const SUMMARY_REQUEST = `[Synaptik] Write the summary of the side discussion above, about {{part}} of the block, for the main conversation, and whether it is worth sending.

If the person said in the discussion what the summary should hold or how it should read, follow that first. Cover where the discussion ended up, its latest agreed version, not how it got there.

${SUMMARY_GUIDANCE}

${VERDICT_GUIDANCE}

{{switch}}

Reply with these two parts alone, exactly in this form, and nothing else:

<summary>
...
</summary>
<verdict>include</verdict> or <verdict>exclude</verdict>`

// The switch as it stands, for the summary request.
export const SWITCH_UNSET = `Your verdict sets whether the summary goes into the person's review.`

export const SWITCH_OFF_SET = `The person left this out of their review: the summary may be empty.`

// The person switched the thread on: they want something sent.
export const INCLUDED_ANYWAY = `The person chose to include this discussion in their review, so write something even if it holds no change: a Context section, in the person's voice, saying what they looked into and what they took from it, so that the main conversation, which never saw it, knows it. Not an instruction to keep things as they are, and not a reference to the discussion's content without its substance: "Context: I asked how greet would look in Java, C# and C++; just curious, no change." Keep it simple and short: a sentence or two. Use Actions instead only if the discussion asked for a change.`
