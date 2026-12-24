// Internal boundary for synthetic full pages only. No production transport.
export function readPage({ chat, pagination, sync }) {
  if (sync?.base != null || !chat?.id || !Array.isArray(chat.turns) ||
      !pagination || typeof pagination.hasMore !== 'boolean' ||
      (pagination.hasMore ? !pagination.nextBefore : pagination.nextBefore !== null))
    throw new TypeError('Expected full chat view with pagination')
  const turns = chat.turns.map(turn => {
    if (!turn.id || !Array.isArray(turn.userVersions) || !Array.isArray(turn.candidates) ||
        turn.candidates.some(c => !c.id || !Array.isArray(c.replyVersions)))
      throw new TypeError('Invalid turn shape')
    return turn
  })
  return { chatId: chat.id, turns, nextBefore: pagination.nextBefore }
}
