# Privacy

Synaptik is a mod for Claude Code. It runs on your machine, inside your Claude
Code session.

## What Synaptik collects

Nothing. Synaptik has no server, no analytics and no telemetry. Its authors
receive no data from it.

## What it sends

Everything Synaptik sends goes through Claude Code, to the same model and
account as your session, and only when you discuss a block:

- **A thread's agent:** discussing a block starts an agent, a fork of the main
  conversation. It is told the block, or the line or row, and you then talk to
  it in its own view. Like any agent in Claude Code, it works under your
  session's permission mode.
- **A thread's summary:** after each of the agent's turns, Synaptik asks for a
  summary of the thread, from the agent's conversation. It is added to no
  conversation.

[Anthropic's privacy policy](https://www.anthropic.com/legal/privacy) covers
these requests, as it covers the rest of your session.

The main agent hears nothing of a thread but its summary, and your review
reaches it only when you send it yourself, as an ordinary prompt.

## What it keeps

Your marks, comments and threads stay in Claude Code's memory for the session,
threads on earlier replies too. Reloading the mod keeps them; resuming the
session starts without them. Synaptik never saves them to a file, and nothing
is written into the conversation. A thread's agent is an ordinary agent of the
session, kept as Claude Code keeps any. Other mods running in the same session can read them, as they
can read any mod's session values.

## Contact

[hello@synaptik.app](mailto:hello@synaptik.app). For security issues, see
[SECURITY.md](SECURITY.md).
