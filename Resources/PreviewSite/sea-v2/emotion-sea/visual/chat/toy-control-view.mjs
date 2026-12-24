// Reused from the 1.0 web/chat/toy-control-view.js projection.
// A saved request and its write receipt, never a live device indicator or control.
const modes = { gentle: '温柔', warmup: '升温', surge: '波澜', wild: '强烈' };
const statuses = {
  written: ['已发送', '启动指令已写入蓝牙；设备未提供实际动作回执。'],
  stop_written: ['已发送停止', '停止指令已写入蓝牙；请以设备实际状态为准。'],
  pending: ['结果未确认', '已记录指令，但没有保存最终写入结果；不会自动补发。'],
  skipped: ['未执行', '本轮指令未执行。'],
  rejected: ['未执行', '本轮指令未通过检查，没有发送。'],
  uncertain: ['状态未知', '无法确认写入结果，请检查设备，必要时使用机身按钮停止。'],
};
const strength = value => Number.isInteger(value) && value >= 0 && value <= 100 ? value === 0 ? '0（关闭）' : String(value) : '未记录';
export function toyControlView(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return null;
  const [status, summary] = Object.hasOwn(statuses, record.status) ? statuses[record.status] : ['结果未确认', '这条记录没有可确认的写入结果。'];
  const lines = [summary];
  if (typeof record.reason === 'string' && record.reason) lines.push(record.reason.slice(0, 500));
  if (record.action === 'stop') lines.push('', '本轮指令：停止三路并关闭控制。');
  else if (record.action === 'play' && Array.isArray(record.steps) && record.steps.length) {
    const steps = record.steps.slice(0, 24);
    const total = steps.every(step => Number.isInteger(step?.seconds) && step.seconds >= 1 && step.seconds <= 120)
      ? steps.reduce((sum, step) => sum + step.seconds, 0) : null;
    lines.push('', `本轮计划：${steps.length} 段${total === null ? '' : `，共 ${total} 秒`}。`);
    steps.forEach((step, index) => {
      const seconds = Number.isInteger(step?.seconds) && step.seconds >= 1 && step.seconds <= 120 ? `${step.seconds} 秒` : '时长未记录';
      const mode = Object.hasOwn(modes, step?.mode) ? modes[step.mode] : '模式未记录';
      lines.push(`${index + 1}. ${mode} · ${seconds}`, `   震动 ${strength(step?.vibration)} · 吮吸 ${strength(step?.suction)} · 微电流 ${strength(step?.electric)}`);
    });
    lines.push('', '以上是本轮计划，不代表每一段都已执行；当前状态请看「设备」。');
  } else if (record.status !== 'rejected') lines.push('', '这条旧记录未保存具体通道、档位和时长。');
  return { title: `啵啵贝 · ${status}`, text: lines.join('\n') };
}
