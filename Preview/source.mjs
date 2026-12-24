import {createChatSimulation} from './simulation.mjs';

function turn(id, user, reply, minute) {
  const createdAt = `2026-12-25T08:${minute}:00.000+08:00`;
  return {
    id, status: 'completed', selectedUserVersionId: `u-${id}`,
    userVersions: [{id: `u-${id}`, text: user, createdAt}],
    selectedCandidateId: `c-${id}`,
    candidates: [{id: `c-${id}`, selectedReplyVersionId: `r-${id}`,
      replyVersions: [{id: `r-${id}`, text: reply, createdAt,
        parts: [{id: 'speech', kind: 'text', text: reply}]}]}]
  };
}

export function createOfflineSource() {
  const source = createChatSimulation([
    turn('preview-1', '我想看看小窝装进手机以后是什么样子。',
      '欢迎来到 LynxDen 的离线小窝。\n\n这里沿用情绪海 2.0 的界面，你可以切换海面、聊天、此刻、日历和更多。', '00'),
    turn('preview-2', '这些是我的真实聊天吗？',
      '这些都是专门准备的示例文字。\n\n这一版没有连接后端，也不会请求小克或其他 AI；页面里的设置与操作只供你体验。', '01'),
    turn('preview-3', '那我可以点一点试试吗？',
      '可以呀。试着切换日夜、打开便签，或者输入一句话，看看离线模拟的气泡和滚动效果。', '02')
  ], []);
  source.chatId = 'synthetic-sea';
  source.featureApi = false;
  for (const method of ['read', 'refresh']) {
    const original = source[method].bind(source);
    source[method] = async args => {
      const result = await original(args);
      result.pagination.hasMore = false;
      result.pagination.nextBefore = null;
      return result;
    };
  }
  return source;
}
