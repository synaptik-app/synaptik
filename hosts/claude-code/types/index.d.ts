// The $.state contract: what the hooks keep, and the drawings read.

export type Mark = 'accept' | 'reject' | 'comment'

// A thread (src/threads.ts keeps the same shape; this contract may import nothing).
// Held in a fork agent of its own (D52), kept by an id of Synaptik's own, its
// anchor with it, so it outlives its reply (#194).
export type Thread = {
  key: string
  anchor: { block: string; part?: { source: string; text: string; reference: string } }
  agentId?: string
  isEarlier?: boolean
  turns?: { role: 'person' | 'agent'; text: string }[]
  ready?: string
  latest?: string
  answers: number
  included: boolean
  isIncludeSet: boolean
  summary?: string
  summarizedAt: number
}

declare module 'claude-code' {
  interface PluginState {
    synaptik: {
      isOn: boolean
      isWorking: boolean
      lastText: string
      selected: number
      // By part: a block's index, or a code line's key (src/blocks.ts).
      marks: Record<string, Mark>
      comments: Record<string, string>
      isCommenting: boolean
      focusedVerb: string
      isPaneShown: boolean
      commentSeed: string
      commentSeq: number
      // By thread id (src/threads.ts): on the reply under review and earlier ones.
      threads: Record<string, Thread>
    }
  }
}
