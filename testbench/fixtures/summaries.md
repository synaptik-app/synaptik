## Summaries test

What a thread's summary says, whether it is sent, and how the include switch decides (D52). Opening a thread and its view are the threads test: discuss a block, then `ctrl+x tab` and `⏎` on `▸ back to discussion`, and talk to its agent in the prompt box. Fullscreen (`/tui fullscreen`), at least 144 columns. Each kind of thread below is on its own block: start a review (the band's "click here to review the reply"), click the block, and press `d`.

For the session store, use Redis with a 5-minute TTL on every entry, keyed by user id.

```ts
export function retry(fn: () => Promise<void>, times = 3) {
  return fn().catch(err => (times > 0 ? retry(fn, times - 1) : Promise.reject(err)))
}
```

| Option | Latency | Durability |
|---|---|---|
| Redis | low | snapshots |
| Postgres | medium | full |

> A Markdown blockquote is drawn as an indented, quoted passage, and Synaptik treats the whole quote as one block.

Next, I'll add the rate limiter to the login endpoint and run `npm test` once it's in.

### Steps

Each step says what to **do**, then what to **expect**. Mark each expectation: ✓ if you saw it, ✗ with a comment if not. Marks on the reply above are part of the test, not results.

**What the summary says**

1. **Do:** on the Redis paragraph, ask `should the TTL be longer for admins?`, then `ok, 30 minutes for admins`
   - **Expect:** the answer says what to do, and doesn't claim to have done it
   - **Expect:** under the latest answer, a `│` quote opening with `Context:`: what was discussed and what came of it, with no "I" or "you"
   - **Expect:** then `Actions: Use a 30-minute TTL for admin sessions.` or close to it: an instruction, not a recap
   - **Expect:** the band's switch turned itself on, and the suggestion has the summary under `❝ "For the session store…"`
2. **Do:** on the code block, ask `this retries with no delay, can you add a backoff?`, then `yes, exponential, starting at 100 ms`
   - **Expect:** `Actions:` names the work: what to edit and how, e.g. "Edit retry: add exponential backoff starting at 100 ms"
   - **Expect:** a step you didn't ask for but the agent thinks is needed (a test, say), if any, ends with `(suggested)`
3. **Do:** on the table, ask `which one for sessions?`, then `Redis then, durability isn't needed`
   - **Expect:** `Decisions:` comes before any `Actions:`, records Redis with its reason, and says Postgres was ruled out and why
4. **Do:** on the last paragraph, ask `should the limiter count per IP or per account?`, and don't answer its question back
   - **Expect:** `Open questions:` has it
5. **Do:** in the code block's thread, ask `show me the exact function`, then `yes, use exactly that`
   - **Expect:** the function under the Action it settles, as a fenced block; no section of its own
   - **Expect:** `◂ back`: in the suggestion, the fenced lines keep their indentation
6. **Do:** in the Redis thread, ask `I'll write the migration myself; just note it`
   - **Expect:** an action about the migration that ends with `(I'll do this)`
7. **Do:** in any thread with more than one kind of point, read the summary
   - **Expect:** each label appears once; several points under one label are `- ` lines
   - **Expect:** it stands on its own: nothing like "the equivalents" or "as discussed", no "now" or "then"

**A thread that only explains**

8. **Do:** on the blockquote paragraph, ask `what is a blockquote?`
   - **Expect:** `○ not included in the review` under the answer, the switch off, and nothing added to the suggestion
9. **Do:** switch it on, on the band
   - **Expect:** `writing…` beside the switch, then a quote with `Context:` alone: what was discussed and what came of it
10. **Do:** ask `and in HTML?`
    - **Expect:** the switch stays on, and the `Context:` is rewritten to cover both

**The switch by hand**

11. **Do:** in the Redis thread, switch it off
    - **Expect:** under the latest answer, `○ not included in the review` in place of the quote, and it leaves the suggestion
12. **Do:** ask `and for guests?`
    - **Expect:** an answer, the switch still off, and no quote
13. **Do:** switch it on again
    - **Expect:** `writing…`, then a summary covering the whole thread, guests included

**Tools**

14. **Do:** in the code block's thread, ask `count the lines of fixtures/summaries.md`
    - **Expect:** `Context:` ends with what the agent ran and what came of it (the command, the count), and no file contents

**Changing it, and several threads**

15. **Do:** in a thread with a summary of several points, ask `drop the last point from the summary`
    - **Expect:** the next summary leaves it out, and the suggestion follows
16. **Do:** press `◂ back`, look at the suggestion and the band
    - **Expect:** only the threads switched on are in it, in the reply's order
    - **Expect:** the band counts them, e.g. `❝3`

When you're done: go back to the reply, click the first **Expect:**, mark every expectation, press `q`, `Tab`, then `⏎`. The test session answers with a table of your results.
