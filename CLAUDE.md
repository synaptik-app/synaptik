# Synaptik

A Claude Code mod: review the agent's last reply in place — accept, reject,
comment, discuss — and compile that review into one prompt.

## Read first

- **`docs/spec/`** — what to build. Present tense, examples throughout. This is
  the contract; follow it. One file per topic, numbered and named as the DRs;
  start at its `README.md`.
- **`docs/decisions/`** — the decision records (**DRs**): why it is built this
  way, and what was deliberately left out. One file per topic, every DR indexed
  in its `README.md`. Read it before proposing a change to the spec, because
  most obvious ideas were already considered and cut for a reason.

**DR** = decision record. A DR is cited by its ID: `P` principle, `D` decision,
`E` extension (proposed) — "D29", "E15". A topic's DRs are cited by file:
"navigation DRs" = `docs/decisions/03-navigation.md`.

If the two disagree, the spec is wrong — fix it.

Anything marked ⚠️ in the spec is **unverified against the mods API**. Do not
rely on it or build on it without checking first.
`docs/spec/08-claude-code-api.md` holds what the spike answered and what is still
open.

## Layout

```
hosts/claude-code/
├── hooks/register.tsx   every hook, and the only file that touches $.
├── hooks/views/         the drawings: elements, plain data, callbacks — no $
├── hooks/client/        a block's own Client surface (D41): props in, post out — no $
├── hooks/ui.ts          constants the hooks and views share — no $
├── types/index.d.ts     the $.state contract
├── src/                 pure logic: blocks, compile, keys, layout, tally…
└── tests/               UI tests on the test kit's $; fixtures.generated.ts comes from testbench/
```

**`$` stays in `register.tsx`.** Claude Code's mod loader follows `$` only into
functions declared in the same file, never across an import — a module that
passes `$` to an imported function does not load. So the hooks can't be split
by surface; the drawings can: a view takes the elements (`$.ui.resolve(e)`),
plain data, and callbacks that `register.tsx` builds (#49).

**`site/` is synaptik.app**, not part of the plugin: a home page and `/privacy`
in plain HTML and CSS under `site/public/`, with no build step, no scripts and
nothing loaded from other sites (#254). Workers Builds deploys it from `main`
via `site/wrangler.jsonc`; `site/README.md` says how. Its privacy page states
what the mod sends: keep it in step with `PRIVACY.md` when that changes (#257).

## Rules

**`src/` never mentions a host type.** Its functions take and return plain data —
strings, arrays, the `Tray` map. No `$`, no event objects, no element trees in
any signature. `register.tsx` depends on `src/`; never the reverse.

*The test:* `claude plugin test` runs `src/` and `tests/` with no session. `tests/`
drives the mod through the test kit's `$` on purpose; **if a test in `src/` needs a
mock `$`, the separation has leaked.**

**Never interfere with the prompt/response flow.** Nothing reaches the agent that
the person did not see and choose; the mod never writes the prompt box behind
their back, submits on its own, or holds a turn. No markers or identifiers in
what is sent — they are noise. The agent knowing the mod exists is fine
(`decisions/00-principles.md` P1, revised). Sending is a suggestion the person
takes (`$.prompt.suggest`) and sends with `⏎`; the mod never submits (D30).
A thread is the mod's own fork agent, talked to in its own view (D52): its
summary is asked in a call of the mod's own after each turn, nothing is added to
what the person types, and its reports are consumed (`agent.report`), so the main
conversation hears nothing of it but the summary the person sends.

**The mod relays; it does not analyse.** It captures what the user meant and
hands it over verbatim. It does not reconcile contradictory marks, decide what is
worth sending, or infer intent. The agent interprets.

**Fail to vanilla.** Every hook registration gets `.catch(handler)` returning
`next(e)`. A hook that throws or exceeds its 10-second budget is skipped, so a
failure must leave plain Claude Code rendering — never a half-drawn transcript.

**Hold no state the conversation depends on.** Blocks are derived at render time;
nothing is written into the conversation. The tray and the threads live in
memory: a mod reload keeps them, a resume starts without them (D52, #276).
Disabling mid-flow costs only the review in progress; a thread's agent stays an
ordinary agent.

**No tool hooks.** The mod reads what the transcript already holds and never
gates, modifies or executes a tool call. See `decisions/00-principles.md` P3.

## Commands

```bash
claude --plugin-dir ./hosts/claude-code     # load for one session; reloads on save
claude plugin validate ./hosts/claude-code  # list hooks and API calls, without running
claude plugin validate --strict ./hosts/claude-code  # and fail on a type error
claude plugin test ./hosts/claude-code      # run *.test.ts, no session needed
node scripts/fixtures.mjs                   # after editing testbench/fixtures: regenerate the tests' copy
node scripts/fixtures.mjs --check           # what CI runs: fails if the generated copy is stale
npx -y -p typescript@7.0.2 tsc --noEmit -p hosts/claude-code  # types, from a session's
```

`validate` type-checks with no session; CI runs it.
`tsc` reads the API types Claude Code writes when a session loads the mod, which
takes a login.

**Testing by hand:** `testbench/` holds fixed replies to mark up. Start a session
there (`cd testbench && claude --plugin-dir ../hosts/claude-code`) and ask it to
run a test — `smoke` first on every build, then by area: `render`, `review`,
`comments`, `code`, `tables`, `threads`, `summaries`, `nesting`, `classic`; and
rarely `split`, `long`, `neighbour`. Each is a flow of **Do:** steps with
**Expect:** lines to mark. Its own `CLAUDE.md` says how; results go to issues
#11–#13.

## API reference

The authoritative spec for the mods API is the types Claude Code writes for the
installed version:

```
hosts/claude-code/.claude-plugin/types/claude-code/index.d.ts
```

Synaptik supports and tests one Claude Code version, **2.1.340**, pinned in CI (D36).
Bumping it is a deliberate change: `plugin.json`'s `engines["claude-code"]`
range, the CI matrix, `release.yml`, the README,
`CLAUDE.md`, `REVIEW.md`, `docs/spec/08-claude-code-api.md`, the bug template,
and a revision line on D36; then the ruleset's required check.

**Trust that over the published docs or over anything in these files** — the API
is young and the docs lag. Published reference:
https://code.claude.com/docs/en/plugins/mods/reference

## Working on this

**Issues have a type** — Bug, Feature or Task — set with the issue, never a `bug`
or `enhancement` label; those labels don't exist. Other labels (`design`,
`field-note`, `upstream`, …) still apply.

DRs are the rules to build by, not a record of what is built. If the work needs
something a DR doesn't allow, or would break one, stop and ask to revise it,
supersede it or mark it dead — never work around it.

Keep the DRs current when a decision changes. DR numbers are never reused or
renumbered; a superseded DR is marked and says what replaced it. The history is
the point.

A DR's **Considered** holds the alternatives weighed in the design and why they
lost. What was built during the work and then dropped, and how the work got
there, goes in the PR or the issue as a comment, not in the DR.
