# Keys

### D32 — Key bindings belong to the person
**Status:** settled · added 2026-10-15

A mod cannot declare key bindings or actions. So **Synaptik works with Claude
Code's defaults** (`ctrl+x tab`, the arrows, Tab, ⏎, letter hotkeys), and the
band names those defaults. Better keys are the person's own `keybindings.json`:
documented, and **never read or written by Synaptik**. A mod that reads the
person's environment and writes one of their files needs a reason far stronger
than one key setting.

**Cost, accepted:** someone who rebound those keys sees the default named; their
keys still work.

Recommended, for classic's pane: a single chord for `abovePrompt:focus` in
`Chat`, and ←/→ for `abovePrompt:previous/next` in `Pane`. Costs to state
alongside: `ctrl+s` gives up `chat:stash`; the `Pane` arrows apply to every mod's
pane and swallow the second key of `ctrl+x ←/→` (pane resize).

**Revisions**
- **2026-10-20** — `/synaptik config` would merge the bindings into the file after
  confirmation (D38).
- **2026-10-31** — no key setup, and the file is never read: since D41 only
  classic used it, for one setting (←/→ in place of Tab/⇧Tab, which work), and a
  marketplace submission was near (D42). The band named the chord the person
  bound; now it names the defaults.
- **2026-11-10** — takes in D42.

---

### D39 — The `/synaptik` command
**Status:** settled · added 2026-10-20

One command, its subcommands as arguments:

| Command | Does |
|---|---|
| `/synaptik` | classic: opens the navigator — also when Claude Code held it back on a narrow terminal (#20). Fullscreen: says how to start a review |
| `/synaptik help` | lists the commands and what each does |
| `/synaptik on` / `off` | the kill switch, **this session only**. Off lets the reply, the band and a thread's agent view draw as vanilla, and adds no instructions to prompts in that view; the threads are kept, their agents stay ordinary agents, and on brings it all back. Disabling the mod for good is `/plugin` |
| `/synaptik log` | what the hooks observed, for bug reports |

**Why a bare `/synaptik` opens rather than toggles:** a bare command that switches
the mod off is easy to hit by accident, and opening the review is what a person
typing the mod's name most likely wants. `on`/`off` are explicit.

**Considered: `/synaptik` starting the review in fullscreen.** A command can't hand
the keyboard to the band or to a `Client` (`$.ui.focus` is denied; only a click
focuses a `Client`); only a pane opened with focus could take it, and fullscreen
has no pane of Synaptik's (D41, D52). So there it names the two ways in.

**Revisions**
- **2026-10-27** — fullscreen has no navigator (D41): there it points to the review.
- **2026-12-09** — threads are agents in their own view (D52): off no longer
  closes thread panes, and fullscreen has no pane at all.
- **2026-10-31** — `/synaptik config` (the key setup) removed.

---

## Extensions

### E10 — Config surface (was D26)
**Status:** proposed · added by 2026-10-14

The `userConfig` manifest field declares options and gives a `/config` surface
for free — rows rendered by Claude Code, with `config.set` and `config.describe`
hooks available if a row needs guarding or relabelling. No option exists yet.

**Its real purpose is hedging the unknowns.** Several decisions in this document
were made on reasoning rather than use, and the honest position is that some will
be wrong. Making those configurable converts a wrong guess from a rewrite into a
default change:

| Option | Hedges |
|---|---|
| Marks only while reviewing | E17 — for coexisting with mods that draw on replies |
| Which verbs are enabled | D2 — maybe reject is never used, maybe comment is everything |
| Entry key | D20 — unresolved, and terminal-dependent |
| Gutter vs background highlight | D21 — depends on Q10's answer |
| Threads default excluded or included | D3 — flips to classifier-driven under E6 |
| Quote length in the compile format | §9 of the spec — 6–8 words is a guess |

**But config is not a substitute for deciding.** A mod with twenty options is a
mod nobody tuned. Add an option when use reveals a genuine split, not in
anticipation of one.

---

## Superseded

### D42 — No key setup: Synaptik reads and writes no key bindings
**Status:** superseded → D32 · added 2026-10-31

There is no `/synaptik config`, and Synaptik never reads `keybindings.json`. This
supersedes D38 and D32's reading of the file. Since D41 only the classic renderer
used them, for one setting: ←/→ in place of Tab/⇧Tab, which work. That doesn't
justify a mod that reads the person's environment and writes one of their files,
least of all before a marketplace submission.

**Cost, accepted:** the band names Claude Code's defaults (`ctrl+x tab`, `tab/⇧tab`).
Someone who rebound those keys sees the default named; their keys still work.

**Revisions**
- **2026-11-10** — superseded by D32, which now states the rule, its reason and its cost.

---

### D26 — Config surface
**Status:** superseded → E10 · added by 2026-10-14

Moved to E10 as an extension.

---

### D38 — `/synaptik config` writes the key bindings, after the person confirms
**Status:** superseded → D42 · added 2026-10-20

As it stood when D42 replaced it: **`/synaptik config` edited
`~/.claude/keybindings.json`**, in the classic renderer only, with one setting,
*Move between actions* (Tab / ⇧Tab, or ← / →). It showed what it would add and
which of Claude Code's keys a choice gave up, and **wrote only when the person
confirmed**. Keys were not `userConfig` options: Claude Code obeys only the
file, and a copy would drift from hand edits.

**Why it went (D42):** one setting, in one renderer, didn't justify reading the
person's environment and writing one of their files.

**Revisions**
- **2026-10-20** — settles D32's candidate; spike on #8.
- **2026-10-27** — classic only (D41, #113).
- **2026-10-28** — one setting, *Move between actions* (#113).
- **2026-10-31** — superseded by D42.
