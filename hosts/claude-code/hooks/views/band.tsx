// The band above the prompt (SPEC §7): Synaptik's lines under whatever lies
// beneath (other mods', Claude Code's own) — a header, what is staged, and what
// the keys do now. Plain data and one callback — no `$`.

import type { Elements, RenderElement, RenderNode } from 'claude-code'

import { COMMENT_HINT, END_REVIEW, generational, NEXT_BLOCK, PREVIOUS_BLOCK, STEP_INTO, VERBS } from '../ui'

// The lead of each line under the header: as Claude Code nests its own output,
// so with several mods in the band it is clear which lines are ours.
const NEST = '⎿  '

export type BandModel = {
  // What the chain beneath drew: other mods' lines, Claude Code's own. Drawn
  // during a review too, so their buttons stay in the band's ring (#171).
  beneath: RenderElement | null | undefined
  columns: number
  // What is staged, as the margins mark it ("✓2 ✗1 ✎1"), empty when nothing
  // is; and, outside a review, what the prompt box will do with it: take the
  // suggestion (Tab), send it (the box holds exactly it), or send what the person
  // typed instead (a warning). During a review ⏎ applies an action, so no note.
  staged: string
  stagedAs: 'reviewing' | 'suggested' | 'taken' | 'typed' | 'plain'
  // The last line, just above the prompt: what the keys do right now — or, in
  // fullscreen outside a review, the hooks' rotating hint (a Client) instead.
  action: string
  actionElement?: RenderNode
  isNavigatorShown: boolean
  entryKey: string
  // The press that opens a thread's agent view, which a press in the reply
  // can't (D52): the selected part's thread, or the one a discuss from the reply
  // just started. Only the latter takes the ring first, so the entry key and ⏎
  // open it; otherwise the entry key starts the review, and ← reaches it.
  offer?: string
  isOfferFocused?: boolean
}

export function BandView(
  { Box, Text, Button }: Pick<Elements['terminal'], 'Box' | 'Text' | 'Button'>,
  m: BandModel,
  onOpen: () => unknown,
  onOffer: () => unknown = () => undefined,
) {
  // The tree beneath may hold Claude Code's own drawing (an engine node), and an
  // engine node under a Box with `width` is refused — the whole band then falls
  // back to Claude Code's own. So `width` sits only on Synaptik's lines.
  return (
    <Box flexDirection="column">
      {m.beneath}
      <Box flexDirection="column" width={m.columns}>
        <Text wrap="truncate">Synaptik</Text>
        {m.staged &&
          (m.stagedAs === 'typed' ? (
            <Text color="yellow" wrap="truncate">
              {NEST}
              {m.staged} · ⏎ sends what you typed
            </Text>
          ) : (
            <Text wrap="truncate">
              {NEST}
              {m.staged}
              {m.stagedAs === 'taken' ? (
                <Text dimColor> · ⏎ sends your feedback</Text>
              ) : m.stagedAs === 'suggested' ? (
                <Text dimColor> · tab, then ⏎ to send</Text>
              ) : (
                ''
              )}
            </Text>
          ))}
        {m.offer && (
          <Box flexDirection="row">
            <Text dimColor>{NEST}</Text>
            <Button key="open-thread" plain {...(m.isOfferFocused ? { autoFocus: true as const } : {})} label={m.offer} onPress={onOffer} />
          </Box>
        )}
        {m.actionElement ? (
          m.actionElement
        ) : m.isNavigatorShown ? (
          <Text dimColor wrap="truncate">
            {NEST}
            {m.action}
          </Text>
        ) : (
          // Edge case, design deferred: the navigator is not on screen, so the
          // band offers the press that opens it.
          <Box flexDirection="row">
            <Text dimColor>
              {NEST}
              {m.entryKey}, then{' '}
            </Text>
            <Button key="open-pane" plain autoFocus label="⏎ to review the reply" onPress={onOpen} />
          </Box>
        )}
      </Box>
    </Box>
  )
}

// Fullscreen's keyboard path (D41): the entry key focuses the band, whose ring
// stops on the actions — hidden, since the menu under the selected block in
// the reply shows them — with j / k to move between blocks (↑/↓ scroll the band).
// While a comment is open from here, its field shows in the band.
export type BandKeysModel = {
  // The controls' generation (ui.ts, generational).
  generation: number
  // Whether the hidden controls are drawn: not just after a review ends from the
  // band, so its ring lets go (#203).
  hasControls: boolean
  // Whether Synaptik's review holds the band: only then do its controls carry
  // their hotkeys. Otherwise a key another mod's band button also uses (its own
  // `a`, with the ring on it) would reach Synaptik's instead, whatever the load
  // order (#171).
  hasHotkeys: boolean
  // The comment being typed from the band: its field's key and text.
  comment?: { key: string; text: string }
}

export type BandKeysActions = {
  move: (by: 1 | -1) => unknown
  step: () => unknown
  end: () => unknown
  verb: (n: number) => unknown
  type: (text: string) => unknown
  submit: (text: string) => unknown
}

export function BandKeysView(
  { Box, Button, Input }: Pick<Elements['terminal'], 'Box' | 'Button' | 'Input'>,
  band: RenderElement,
  m: BandKeysModel,
  actions: BandKeysActions,
) {
  return (
    <Box flexDirection="column">
      {band}
      {m.comment && (
        // Shown: only the field draws its own cursor (it never reports it), and
        // the comment also shows in place, under its block, without one.
        <Box>
          <Input
          key={m.comment.key}
          placeholder="comment"
          submitLabel={COMMENT_HINT}
          // Several lines: Shift+⏎ or a backslash before ⏎ (#16).
          rows={3}
          value={m.comment.text}
          onInput={value => actions.type(value)}
          onSubmit={value => actions.submit(value)}
          />
        </Box>
      )}
      {m.hasControls && (
        <Box display="none">
          {VERBS.map((v, n) => (
            <Button
              key={generational(v.key, m.generation)}
              plain
              {...(m.hasHotkeys ? { hotkey: v.hotkey } : {})}
              autoFocus={n === 0 ? true : undefined}
              label={v.glyph}
              onPress={() => actions.verb(n)}
            />
          ))}
          <Button key={generational(NEXT_BLOCK, m.generation)} plain {...(m.hasHotkeys ? { hotkey: 'j' } : {})} label="next block" onPress={() => actions.move(1)} />
          <Button key={generational(PREVIOUS_BLOCK, m.generation)} plain {...(m.hasHotkeys ? { hotkey: 'k' } : {})} label="previous block" onPress={() => actions.move(-1)} />
          <Button key={generational(STEP_INTO, m.generation)} plain {...(m.hasHotkeys ? { hotkey: 's' } : {})} label="step in or out" onPress={() => actions.step()} />
          <Button key={generational(END_REVIEW, m.generation)} plain {...(m.hasHotkeys ? { hotkey: 'q' } : {})} label="end review" onPress={() => actions.end()} />
        </Box>
      )}
    </Box>
  )
}

// The band under a thread's agent view (D52): the thread's line, the way back to
// the reply, and the include switch once the thread has answered (#270), with
// its note while a summary is being asked.
export type ThreadBandModel = {
  beneath: RenderElement | null | undefined
  columns: number
  // The thread's agent label: where, and what.
  label: string
  hasSwitch: boolean
  included: boolean
  note?: string
}

export type ThreadBandActions = {
  back: () => unknown
  toggle: () => unknown
}

export function ThreadBandView(
  { Box, Text, Button }: Pick<Elements['terminal'], 'Box' | 'Text' | 'Button'>,
  m: ThreadBandModel,
  actions: ThreadBandActions,
) {
  return (
    <Box flexDirection="column">
      {m.beneath}
      <Box flexDirection="column" width={m.columns} marginTop={1}>
        <Text wrap="truncate">
          Synaptik <Text dimColor>{m.label}</Text>
        </Text>
        <Box flexDirection="row">
          <Text dimColor>{NEST}</Text>
          <Button key="thread-back" autoFocus label="◂ back" onPress={actions.back} />
          {m.hasSwitch && <Text> </Text>}
          {m.hasSwitch && <Button key="thread-include" label={m.included ? '✓ include in review' : '○ include in review'} onPress={actions.toggle} />}
          {m.note && <Text dimColor>{` · ${m.note}`}</Text>}
        </Box>
      </Box>
    </Box>
  )
}
