import type { DayStatus } from '../types'

/**
 * 家长自动点评模板（PRD 11.2 / 11.3）
 *
 * 边界：80% 归入 80% 以上，50% 归入 50%～80%。
 * 特殊状态日不生成负面点评。
 */

export const AUTO_COMMENT = {
  allDone: '🌟 今天的任务全部完成啦，你真是一个认真负责的小朋友！',
  great: '🎉 今天表现非常棒，已经完成了大部分任务！',
  progress: '🌈 今天又进步了一点点，继续加油！',
  encourage: '💪 今天可能遇到了一些困难，明天我们再一起努力！',
  special: '🌈 今天是特殊情况，好好休息，养足精神！',
  noTask: '🌈 今天没有安排任务，自由地玩耍吧！',
} as const

export function generateAutoComment(
  completedCount: number,
  plannedCount: number,
  status: DayStatus,
): string {
  if (status !== 'normal') return AUTO_COMMENT.special
  if (plannedCount === 0) return AUTO_COMMENT.noTask
  const rate = completedCount / plannedCount
  if (rate >= 1) return AUTO_COMMENT.allDone
  if (rate >= 0.8) return AUTO_COMMENT.great
  if (rate >= 0.5) return AUTO_COMMENT.progress
  return AUTO_COMMENT.encourage
}
