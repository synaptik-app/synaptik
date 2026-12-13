## Threads test

Discussing a block (D52): discuss starts the block's own agent, which you talk to in its view, with Claude Code's own prompt box. The band takes you there and back, and holds the include switch. What the summaries say is the summaries test. Fullscreen (`/tui fullscreen`). Only a press on the band can switch views, so a discuss from the reply leaves the band offering the thread. Before clicking a block after a thread, click **the hint**: the band's "click here to review the reply".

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

**Opening a thread**

1. **Do:** click the band's "click here to review the reply", then click the Redis paragraph, press `d`
   - **Expect:** no pane opens; the band's last lines offer `▸ back to discussion`
   - **Expect:** Claude Code's agent list has a new agent, `❝ block 1 · For the session store, use…`
2. **Do:** press `ctrl+x tab`, then `⏎`
   - **Expect:** the view switches to the agent's: its first row is the Redis paragraph, dim, after `❝`, and the agent's reply is one short line saying it's ready
   - **Expect:** the band reads `Synaptik ❝ block 1 · …` with `[ ◂ back ]`, and no include switch yet
3. **Do:** in the prompt box, type `why not memcached?`, press `⏎`
   - **Expect:** the agent answers in its view, as any agent does
   - **Expect:** a moment later, under the answer, a dim `⎿` line: `put in your review:` and the summary, or `not sent · switch it on to include`
   - **Expect:** the band shows the include switch, with `writing…` beside it while the summary is asked
4. **Do:** type a long message with a few `\` then `⏎` new lines, don't send it
   - **Expect:** the prompt box grows with it, and a long one shows Claude Code's `↑ N more` line; then clear it
5. **Do:** press `◂ back` on the band
   - **Expect:** the main view is back, and the Redis paragraph has ❝ in its margin if the switch is on; none if it's off
   - **Expect:** the main conversation shows nothing of the thread: no notice, no new turn

**From the band, and again**

6. **Do:** click the hint, click the code block, press `ctrl+x tab`, then `d`
   - **Expect:** straight into a new agent's view, for the code block: `❝ block 2 · …` in the agent list
7. **Do:** press `◂ back`, click the hint, click the Redis paragraph, press `d`
   - **Expect:** no new agent in the list; the band offers `▸ back to discussion · 2 threads`
8. **Do:** press `ctrl+x tab`, then `⏎`
   - **Expect:** the same Redis agent, with the earlier conversation in it

**Lines and rows**

9. **Do:** back to the reply; click the hint, click the code block, press `s`, `↓`, `d`, then `ctrl+x tab` and `⏎`
   - **Expect:** an agent labelled `❝ block 2 line 2 · …`, its first row the line alone, in the block's fences
10. **Do:** back; click the hint, click the table, press `s`, `↓`, `d`, then `ctrl+x tab` and `⏎`
    - **Expect:** an agent labelled `❝ block 3 row 2 · …`, its first row the row as a record: `Option: Postgres`, `Latency: medium`, `Durability: full`, one a line

**Tools and permissions**

11. **Do:** in the default mode (Shift+Tab until the footer names no mode), open the Redis thread and ask `count the lines of fixtures/threads.md`
    - **Expect:** the agent runs a tool; Claude Code asks its permission in the prompt box, as for any agent
    - **Expect:** after you allow it, it answers with the count, and the summary under it says what it found (`Context:`)
    - **Expect:** the main view gets no notice of it, and starts no turn

**Off and on**

12. **Do:** `/synaptik off`, then ask the Redis thread `and for guests?`
    - **Expect:** the answer, with no `⎿` summary under it, and the band without the thread's controls
13. **Do:** `/synaptik on`
    - **Expect:** a summary covering `and for guests?` appears under the answer

**After a new reply**

14. **Do:** with the Redis thread switched on, press `◂ back`, type `say hi` in the prompt box and send it
    - **Expect:** the main chat answers; the new reply's blocks have no ❝, and the band offers no thread
15. **Do:** open the Redis thread from `/tasks`
    - **Expect:** its view as before: the Redis paragraph above the ready line, and under the latest answer `○ not included in the review`: the new reply switched it off
    - **Expect:** the band reads `[ ◂ back ] [ ○ include in review ]`
16. **Do:** ask `and 30 minutes for admins?`, and wait for the answer
    - **Expect:** the summary under it starts with `Context:`, saying what the Redis paragraph proposed; the switch turns itself on if it holds a change
17. **Do:** press `◂ back`, start a review, and look at the suggestion
    - **Expect:** first, `❝ On your earlier reply ("For the session store, use..."), block 1:` with the summary under it
    - **Expect:** the band's count includes it

**After a resume**

18. **Do:** quit, resume this session (`claude -r`, with the same `--plugin-dir`), and before any prompt in the main chat, open a thread on any block and ask something
    - **Expect:** its agent starts and answers: threads work before the main chat's first turn
19. **Do:** select the Redis paragraph
    - **Expect:** no `▸ back to discussion`: threads don't outlive a resume (#276)

When you're done: go back to the reply, click the first **Expect:**, mark every expectation, press `q`, `Tab`, then `⏎`. The test session answers with a table of your results.
