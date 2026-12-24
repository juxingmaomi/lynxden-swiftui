// V1 internal read model. The adapter owns immutable page snapshots.
export function choices(turn) {
  return turn.candidates.filter(c => c.replyVersions.some(
    v => v.id === c.selectedReplyVersionId && !v.discardedAsError))
}

export function visible(turn, previewId = null) {
  const user = turn.userVersions.find(u => u.id === turn.selectedUserVersionId) ?? null
  const candidate = choices(turn).find(c => c.id === (previewId ?? turn.selectedCandidateId)) ?? null
  const reply = candidate?.replyVersions.find(v => v.id === candidate.selectedReplyVersionId) ?? null
  return { user, candidate, reply }
}

export function readingKey(chatId, turn, previewId, side, partId = null) {
  const { user, candidate, reply } = visible(turn, previewId)
  return JSON.stringify([chatId, turn.id, side, side === 'user' ? user?.id : candidate?.id,
    side === 'user' ? null : reply?.id, partId])
}

export function toolState(status) {
  return ['running','succeeded','failed','cancelled'].includes(status) ? status : 'unknown'
}

// A single focus per reader. Request tokens are local identities, never sent on the wire.
export function createReader() {
  let chatId, turns, before, pending, issue, previews, loaded
  function open(id) {
    chatId = id
    turns = []
    before = pending = issue = null
    previews = new Map()
    loaded = false
  }
  function begin(kind) {
    if (!chatId || !['head','older'].includes(kind)) throw new Error('Invalid read')
    if (kind === 'older' && (!before || pending)) return null
    issue = null
    pending = Object.freeze({ chatId, kind, before: kind === 'older' ? before : null })
    return pending
  }
  function fail(token, reason) {
    if (!pending || token !== pending) return false
    pending = null
    issue = reason
    return true
  }
  function accept(token, page) {
    if (!pending || token !== pending) return false
    const { turns: incoming, nextBefore } = page
    const ids = new Set(incoming.map(t => t.id))
    if (page.chatId !== chatId || ids.size !== incoming.length ||
        (nextBefore !== null && (!nextBefore || nextBefore !== incoming[0]?.id ||
         nextBefore === token.before))) {
      fail(token,'invalid-page')
      return false
    }
    if (token.kind === 'older') {
      const existing = new Set(turns.map(t => t.id))
      if (nextBefore && existing.has(nextBefore)) {
        fail(token,'stale-cursor')
        return false
      }
      turns = [...incoming.filter(t => !existing.has(t.id)), ...turns]
    } else {
      // Head is a deliberate full replacement, never a delta or a background refresh.
      turns = incoming.slice()
      for (const [id, value] of previews) {
        const turn = turns.find(t => t.id === id)
        if (!turn || !visible(turn,value).reply) previews.delete(id)
      }
    }
    before = nextBefore
    loaded = true
    pending = null
    return true
  }
  function preview(id, value) {
    const turn = turns.find(t => t.id === id)
    if (!turn || (value !== null && !visible(turn,value).reply)) return false
    if (value === null) previews.delete(id)
    else previews.set(id,value)
    return true
  }
  function snapshot() {
    return { chatId, turns: turns.slice(), nextBefore: before, pending, issue, loaded,
      previews: new Map(previews) }
  }
  return { open, begin, accept, fail, preview, snapshot }
}
